import type { Prisma } from "../generated/prisma/client.js";

export const telegramText = {
  ASSIGNED: "Вам назначили новую работу.",
  SUBMITTED: "Ученик сдал работу.",
  REVIEWED: "Ваша работа проверена.",
  PAYMENT: "В кабинете обновили учёт перевода.",
  REMINDER: "В ближайший час начнётся занятие.",
} as const;

type Kind = keyof typeof telegramText;

export const telegramPreference = {
  ASSIGNED: "notifyWork",
  SUBMITTED: "notifyWork",
  REVIEWED: "notifyWork",
  PAYMENT: "notifyPayments",
  REMINDER: "notifyLessons",
} as const satisfies Record<Kind, string>;

export async function queueTelegram(
  tx: Prisma.TransactionClient,
  recipients: string[],
  kind: Kind,
  eventKey: string,
  path: string,
) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !recipients.length) return;
  const linked = await tx.telegramLink.findMany({
    where: {
      accountId: { in: recipients },
      chatId: { not: null },
      [telegramPreference[kind]]: true,
      account: { enabled: true, mustChangePassword: false },
    },
    select: { accountId: true },
  });
  if (linked.length)
    await tx.telegramNotice.createMany({
      data: linked.map(({ accountId }) => ({
        accountId,
        kind,
        eventKey,
        path,
      })),
      skipDuplicates: true,
    });
}
