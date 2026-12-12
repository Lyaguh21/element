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

export async function metered<
  T extends {
    usage?: {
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
  // Reserve before contacting the provider so simultaneous calls cannot spend the same request.
  const { id } = await db.$transaction(async (tx) => {
    const [cabinet] = await tx.$queryRaw<
      { aiLimit: number | null }[]
    >`SELECT "aiLimit" FROM "Cabinet" WHERE id = ${cabinetId}::uuid FOR UPDATE`;
    if (cabinet.aiLimit !== null) {
      const used = await usedTokens(tx, cabinetId);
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
      if (used >= cabinet.aiLimit)
        throw new HttpException(
          "Лимит токенов ЭлементAI за 30 дней исчерпан",
          429,
        );
    }
    return tx.aiUsage.create({ data: { cabinetId, operation: "PENDING" } });
  });
  const result = await request().catch(async (error) => {
    await db.aiUsage.delete({ where: { id } });
    throw error;
  });
  const completionTokens = result.usage?.completion_tokens ?? 0;
  await db.aiUsage.update({
    where: { id },
    data: {
      operation,
      completionTokens,
      promptTokens:
        result.usage?.prompt_tokens ??
        Math.max(0, (result.usage?.total_tokens ?? 0) - completionTokens),
    },
  });
  return result;
}
