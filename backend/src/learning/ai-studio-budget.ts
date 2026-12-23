import { createHash } from "node:crypto";
import { HttpException, ServiceUnavailableException } from "@nestjs/common";
import type { Database } from "../database.js";

export async function reserveAiStudioBudget(
  db: Database,
  key: string,
  estimatedMicros: number,
) {
  const configured = process.env.YANDEX_AI_KEY_BUDGET_RUB;
  if (!configured) return;
  const maximum = Math.floor(Number(configured) * 1_000_000);
  if (!Number.isSafeInteger(maximum) || maximum <= 0 || maximum > 2_147_483_647)
    throw new ServiceUnavailableException("Проверьте бюджет ключа AI Studio");

  const fingerprint = createHash("sha256").update(key).digest("hex");
  if (estimatedMicros > maximum)
    throw new HttpException("Запрос превышает доступный бюджет AI Studio", 429);

  const reserved = await db.$executeRaw`
    INSERT INTO "AiStudioBudget" ("fingerprint", "committedMicros")
    VALUES (${fingerprint}, ${estimatedMicros})
    ON CONFLICT ("fingerprint") DO UPDATE SET
      "committedMicros" = "AiStudioBudget"."committedMicros" + EXCLUDED."committedMicros"
    WHERE "AiStudioBudget"."committedMicros" <= ${maximum - estimatedMicros}
  `;
  if (reserved !== 1)
    throw new HttpException("Недостаточно средств в бюджете ключа AI Studio", 429);

  return async (actualMicros: number) => {
    await db.aiStudioBudget.update({
      where: { fingerprint },
      data: { committedMicros: { increment: actualMicros - estimatedMicros } },
    });
  };
}
