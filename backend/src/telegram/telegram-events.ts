import type { Prisma } from "../generated/prisma/client.js";

export const telegramText = {
  ASSIGNED: "Вам назначили новую работу.",
  SUBMITTED: "Ученик сдал работу.",
  REVIEWED: "Ваша работа проверена.",
  BUG_REPORT: "В Элементе новое обращение в поддержку.",
  PAYMENT: "В кабинете обновили учёт перевода.",
  REMINDER: "В ближайший час начнётся занятие.",
} as const;

export type TelegramKind = keyof typeof telegramText;

export const telegramPresentation = {
  ASSIGNED: ["Новая работа", "Открыть работу"],
  SUBMITTED: ["Работа сдана", "Перейти к проверке"],
  REVIEWED: ["Работа проверена", "Посмотреть результат"],
  BUG_REPORT: ["Новое обращение в поддержку", "Открыть обращения"],
  PAYMENT: ["Обновление оплаты", "Открыть финансы"],
  REMINDER: ["Скоро занятие", "Открыть занятие"],
} as const satisfies Record<TelegramKind, readonly [string, string]>;

export function telegramMessage(title: string, lines: string[]) {
  const escape = (text: string) => text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return [`<b>${escape(title)}</b>`, "", ...lines.map(escape)].join("\n");
}

export function telegramDate(date: Date, offset: number, dateOnly = false) {
  return new Intl.DateTimeFormat("ru-RU", {
    ...(dateOnly ? { weekday: "long", day: "numeric", month: "long" } : {
      hour: "2-digit", minute: "2-digit",
    }),
    timeZone: "UTC",
  }).format(new Date(date.getTime() + offset * 60_000));
}

export const telegramPreference = {
  ASSIGNED: "notifyWork",
  SUBMITTED: "notifyWork",
  REVIEWED: "notifyWork",
  PAYMENT: "notifyPayments",
  BUG_REPORT: "notifyBugReports",
  REMINDER: "notifyLessons",
} as const satisfies Record<TelegramKind, string>;

export function telegramRoleScope(
  kind: TelegramKind,
): Prisma.AccountWhereInput {
  if (kind === "BUG_REPORT") return { role: "ADMIN" };
  if (kind === "PAYMENT") return { role: { in: ["TUTOR", "PARENT"] } };
  return { role: { in: ["TUTOR", "STUDENT"] } };
}

export async function queueTelegram(
  tx: Prisma.TransactionClient,
  recipients: string[],
  kind: TelegramKind,
  eventKey: string,
  path: string,
) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !recipients.length) return;
  const linked = await tx.telegramLink.findMany({
    where: {
      accountId: { in: recipients },
      chatId: { not: null },
      [telegramPreference[kind]]: true,
      account: {
        enabled: true,
        mustChangePassword: false,
        ...telegramRoleScope(kind),
      },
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
