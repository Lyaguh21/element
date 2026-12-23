import { openAiStudioCredentials, personalAiStudio } from "./ai-studio-credentials.js";
import { HttpException } from "@nestjs/common";
import type { Database } from "../database.js";

export const usageStart = () => new Date(Date.now() - 30 * 86_400_000);

export async function usedTokens(
  db: Pick<Database, "aiUsage">,
  cabinetId: string,
) {
  const { _sum } = await db.aiUsage.aggregate({
    where: { cabinetId, createdAt: { gte: usageStart() } },
    _sum: { promptTokens: true, completionTokens: true },
  });
  return (_sum.promptTokens ?? 0) + (_sum.completionTokens ?? 0);
}

export const monthlyBudget = (plan: string) =>
  plan === "PRO" ? 10_000_000 : 3_000_000;
export function budgetPeriod() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function metered<
  T extends {
    usage?: {
      cost?: number;
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  },
>(
  db: Database,
  cabinetId: string,
  operation: string,
  request: () => Promise<T>,
) {
  const cabinet = await db.cabinet.findUniqueOrThrow({
    where: { id: cabinetId },
    select: { aiStudioSecret: true },
  });
  if (cabinet.aiStudioSecret)
    return personalAiStudio.run(
      openAiStudioCredentials(cabinet.aiStudioSecret, cabinetId),
      request,
    );
  // Reserve before contacting the provider so simultaneous calls cannot spend the same request.
  const { id } = await db.$transaction(async (tx) => {
    const [cabinet] = await tx.$queryRaw<
      { plan: string; aiLimit: number | null }[]
    >`SELECT "plan", "aiLimit" FROM "Cabinet" WHERE id = ${cabinetId}::uuid FOR UPDATE`;
    {
      if (
        cabinet.aiLimit !== null &&
        (await usedTokens(tx, cabinetId)) >= cabinet.aiLimit
      )
        throw new HttpException("Дополнительный лимит токенов исчерпан", 429);
      const current = { cabinetId, createdAt: { gte: budgetPeriod() } };
      const totals = await tx.aiUsage.aggregate({
        where: current,
        _sum: { costMicros: true },
      });
      const missing = await tx.aiUsage.count({
        where: { ...current, operation: "YANDEX_COST_UNKNOWN" },
      });
      if (missing)
        throw new HttpException(
          "Yandex AI Studio не вернула данные для расчёта стоимости. Используйте собственный ключ или обратитесь в поддержку.",
          503,
        );
      const pending = await tx.aiUsage.findFirst({
        where: {
          cabinetId,
          operation: "PENDING",
          createdAt: { gte: new Date(Date.now() - 300_000) },
        },
      });
      if (pending)
        throw new HttpException(
          "Дождитесь завершения предыдущего запроса ЭлементAI",
          429,
        );
      if ((totals._sum.costMicros ?? 0) >= monthlyBudget(cabinet.plan))
        throw new HttpException("Месячный бюджет ЭлементAI исчерпан", 429);
    }
    return tx.aiUsage.create({ data: { cabinetId, operation: "PENDING" } });
  });
  const result = await request().catch(async (error) => {
    await db.aiUsage.delete({ where: { id } });
    throw error;
  });
  const completionTokens = result.usage?.completion_tokens ?? 0;
  const cost = result.usage?.cost;
  const costMicros =
    typeof cost === "number" && Number.isFinite(cost) && cost >= 0
      ? Math.min(2_147_483_647, Math.ceil(cost * 1_000_000))
      : null;
  await db.aiUsage.update({
    where: { id },
    data: {
      operation: costMicros === null ? "YANDEX_COST_UNKNOWN" : operation,
      costMicros,
      completionTokens,
      promptTokens:
        result.usage?.prompt_tokens ??
        Math.max(0, (result.usage?.total_tokens ?? 0) - completionTokens),
    },
  });
  return result;
}
