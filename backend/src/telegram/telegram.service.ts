import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { newSecret, tokenHash } from "../auth/credentials.js";
import { CalendarService } from "../calendar/calendar.service.js";
import { Database } from "../database.js";
import { Prisma } from "../generated/prisma/client.js";
import type { Account } from "../generated/prisma/client.js";
import {
  telegramDate,
  telegramMessage,
  telegramPreference,
  telegramPresentation,
  telegramRoleScope,
  telegramText,
} from "./telegram-events.js";

const blank = {
  tokenHash: null,
  expiresAt: null,
  candidateChat: null,
  candidateLabel: null,
};
const minute = 60_000;
const interval = 45_000;
const privateChat = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? String(value)
    : null;

function allowed(account: Account) {
  if (
    account.mustChangePassword ||
    (account.role !== "TUTOR" &&
      account.role !== "STUDENT" &&
      account.role !== "PARENT" &&
      account.role !== "ADMIN")
  )
    throw new ForbiddenException();
}

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(TelegramService.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private pruneAt = 0;

  constructor(
    private readonly db: Database,
    private readonly calendar: CalendarService,
  ) {}

  private get configured() {
    return (
      /^[a-zA-Z0-9_]{5,32}$/.test(process.env.TELEGRAM_BOT_USERNAME ?? "") &&
      /^[a-zA-Z0-9_-]{32,256}$/.test(
        process.env.TELEGRAM_WEBHOOK_SECRET ?? "",
      ) &&
      !!process.env.TELEGRAM_BOT_TOKEN
    );
  }

  onModuleInit() {
    if (!this.configured || process.env.TELEGRAM_WORKER_DISABLED === "1")
      return;
    const tick = () => {
      if (!this.running)
        this.running = this.run()
          .catch(() => this.log.warn("Не удалось обработать очередь Telegram"))
          .finally(() => {
            this.running = undefined;
          });
    };
    this.timer = setInterval(tick, interval);
    this.timer.unref();
    tick();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  async status(account: Account) {
    allowed(account);
    if (!this.configured)
      return { enabled: false, connected: false, candidate: null };
    const link = await this.db.telegramLink.findUnique({
      where: { accountId: account.id },
    });
    return {
      enabled: true,
      connected: !!link?.chatId,
      candidate:
        link?.expiresAt && link.expiresAt > new Date()
          ? link.candidateLabel
          : null,
      preferences: link && {
        notifyWork: link.notifyWork,
        notifyLessons: link.notifyLessons,
        notifyPayments: link.notifyPayments,
        notifyBugReports: link.notifyBugReports,
      },
    };
  }

  async setPreference(
    account: Account,
    category: keyof Pick<
      import("../generated/prisma/client.js").TelegramLink,
      "notifyWork" | "notifyLessons" | "notifyPayments" | "notifyBugReports"
    >,
    enabled: boolean,
  ) {
    allowed(account);
    if (
      (account.role === "PARENT" && category !== "notifyPayments") ||
      (account.role === "ADMIN") !== (category === "notifyBugReports")
    )
      throw new ForbiddenException();
    if (!this.configured)
      throw new ServiceUnavailableException("Бот платформы ещё не настроен");
    const changed = await this.db.telegramLink.updateMany({
      where: { accountId: account.id, chatId: { not: null } },
      data: { [category]: enabled },
    });
    if (!changed.count)
      throw new ConflictException("Сначала подключите Telegram");
  }

  async create(account: Account) {
    allowed(account);
    if (!this.configured)
      throw new ServiceUnavailableException("Бот платформы ещё не настроен");
    const token = newSecret();
    const expiresAt = new Date(Date.now() + 10 * minute);
    await this.db.$executeRaw`
      INSERT INTO "TelegramLink" ("accountId","tokenHash","expiresAt") VALUES (${account.id}::uuid,${tokenHash(token)},${expiresAt})
      ON CONFLICT ("accountId") DO UPDATE SET "tokenHash"=EXCLUDED."tokenHash", "expiresAt"=EXCLUDED."expiresAt",
        "candidateChat"=NULL, "candidateLabel"=NULL WHERE "TelegramLink"."chatId" IS NULL
    `;
    const link = await this.db.telegramLink.findUniqueOrThrow({
      where: { accountId: account.id },
    });
    if (link.tokenHash !== tokenHash(token))
      throw new ConflictException("Связь уже создана или ссылка обновлена");
    return {
      url:
        "https://t.me/" + process.env.TELEGRAM_BOT_USERNAME + "?start=" + token,
      expiresAt,
    };
  }

  async confirm(account: Account) {
    allowed(account);
    if (!this.configured)
      throw new ServiceUnavailableException("Бот платформы ещё не настроен");
    const current = await this.db.telegramLink.findUnique({
      where: { accountId: account.id },
    });
    if (
      !current?.candidateChat ||
      !current.expiresAt ||
      current.expiresAt <= new Date()
    )
      throw new ConflictException(
        "Откройте актуальную ссылку и запустите бота",
      );
    try {
      const changed = await this.db.telegramLink.updateMany({
        where: {
          accountId: account.id,
          chatId: null,
          tokenHash: current.tokenHash,
          candidateChat: current.candidateChat,
          expiresAt: { gt: new Date() },
        },
        data: { ...blank, chatId: current.candidateChat },
      });
      if (!changed.count)
        throw new ConflictException(
          "Привязка изменилась. Откройте новую ссылку.",
        );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Этот Telegram уже привязан к кабинету");
      throw error;
    }
  }

  async disconnect(account: Account) {
    allowed(account);
    await this.db.$transaction([
      this.db.telegramLink.deleteMany({ where: { accountId: account.id } }),
      this.db.telegramNotice.deleteMany({
        where: { accountId: account.id, sentAt: null },
      }),
    ]);
  }

  async update(secret: string | undefined, body: unknown) {
    const expected = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
    if (
      !this.configured ||
      !secret ||
      Buffer.byteLength(secret) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(secret), Buffer.from(expected))
    )
      throw new ForbiddenException();
    if (!body || typeof body !== "object" || !("message" in body)) return;
    const message = body.message as {
      chat?: { id?: number; type?: string };
      from?: { id?: number; first_name?: string; username?: string };
      text?: string;
    } | null;
    if (
      message?.chat?.type !== "private" ||
      typeof message.text !== "string" ||
      message.from?.id !== message.chat.id
    )
      return;
    const chatId = privateChat(message.chat.id);
    if (!chatId) return;
    if (/^\/stop(?:@[a-z_\d]+)?$/iu.test(message.text.trim())) {
      const record = await this.db.telegramLink.findUnique({
        where: { chatId },
        select: { accountId: true },
      });
      if (record)
        await this.db.$transaction([
          this.db.telegramLink.deleteMany({
            where: { chatId, accountId: record.accountId },
          }),
          this.db.telegramNotice.deleteMany({
            where: { accountId: record.accountId, sentAt: null },
          }),
        ]);
      await this.send(chatId, "Уведомления отключены.", "Открыть кабинет", "/login");
      return;
    }
    const token = /^\/start(?:@[a-z_\d]+)? ([A-Za-z0-9_-]{43})$/iu.exec(
      message.text.trim(),
    )?.[1];
    if (!token) return;
    const username = message.from?.username;
    const label =
      typeof username === "string" && /^[A-Za-z0-9_]{3,32}$/.test(username)
        ? "@" + username
        : (typeof message.from?.first_name === "string"
            ? message.from.first_name.trim().slice(0, 90) || "Telegram"
            : "Telegram") +
          " · " +
          chatId.slice(-4);
    const changed = await this.db.telegramLink.updateMany({
      where: {
        tokenHash: tokenHash(token),
        chatId: null,
        expiresAt: { gt: new Date() },
        OR: [{ candidateChat: null }, { candidateChat: chatId }],
        account: {
          enabled: true,
          mustChangePassword: false,
        },
      },
      data: { candidateChat: chatId, candidateLabel: label },
    });
    const candidate = changed.count
      ? await this.db.telegramLink.findFirst({
          where: { candidateChat: chatId, tokenHash: tokenHash(token) },
          select: { account: { select: { role: true } } },
        })
      : null;
    const destination =
      candidate?.account.role === "ADMIN" ? "/admin?tab=telegram&telegram=connect" :
      candidate?.account.role === "STUDENT" ? "/student/notifications?telegram=connect" :
      candidate?.account.role === "PARENT" ? "/parent/notifications?telegram=connect" :
      candidate?.account.role === "TUTOR" ? "/notifications?telegram=connect" : "/login";
    await this.send(
      chatId,
      changed.count
        ? "Вернитесь в кабинет «Элемент» и подтвердите привязку."
        : "Ссылка устарела. Запросите новую в кабинете.",
      "Открыть кабинет",
      destination,
    );
  }

  private async run() {
    const now = new Date();
    await this.deliver(now);
    if (Date.now() >= this.pruneAt) {
      await this.db.telegramNotice.deleteMany({
        where: {
          createdAt: { lt: new Date(Date.now() - 30 * 24 * 60 * minute) },
        },
      });
      this.pruneAt = Date.now() + 24 * 60 * minute;
    }
    const until = new Date(now.getTime() + 60 * minute);
    let cursor: string | undefined;
    do {
      const page = await this.db.account.findMany({
        where: {
          enabled: true,
          mustChangePassword: false,
          role: { in: ["TUTOR", "STUDENT"] },
          telegram: { chatId: { not: null }, notifyLessons: true },
          ...(cursor && { id: { gt: cursor } }),
        },
        orderBy: { id: "asc" },
        take: 50,
      });
      for (const account of page) {
        try {
          const lessons = await this.calendar.list(account, now, until);
          if (lessons.length)
            await this.db.telegramNotice.createMany({
              data: lessons.map((occurrence) => ({
                accountId: account.id,
                eventKey:
                  "calendar@" +
                  occurrence.key +
                  "@" +
                  occurrence.date.toISOString(),
                kind: "REMINDER",
                path:
                  (account.role === "TUTOR" ? "/schedule" : "/student/schedule") +
                  "?" + new URLSearchParams({
                    item: occurrence.key,
                    date: occurrence.date.toISOString(),
                  }),
              })),
              skipDuplicates: true,
            });
        } catch {
          this.log.warn("Не удалось подготовить напоминание о занятии");
        }
      }
      cursor = page.length === 50 ? page.at(-1)?.id : undefined;
    } while (cursor);
    await this.deliver(new Date());
  }

  private async deliver(now: Date) {
    const hold = new Date(now.getTime() + 10 * minute);
    const claimed = await this.db.$queryRaw<
      {
        id: string;
        accountId: string;
        kind: keyof typeof telegramText;
        eventKey: string;
        path: string;
        createdAt: Date;
      }[]
    >`
      UPDATE "TelegramNotice"
      SET "attempts" = attempts + 1, "availableAt" = ${hold}
      WHERE id IN (
        SELECT id FROM "TelegramNotice"
        WHERE "sentAt" IS NULL AND "availableAt" <= ${now} AND attempts < 6
        ORDER BY "availableAt" LIMIT 20 FOR UPDATE SKIP LOCKED
      )
      RETURNING id, "accountId", kind, "eventKey", path, "createdAt"
    `;
    for (const item of claimed) {
      const link = await this.db.telegramLink.findFirst({
        where: {
          accountId: item.accountId,
          chatId: { not: null },
          [telegramPreference[item.kind]]: true,
          account: {
            enabled: true,
            mustChangePassword: false,
            ...telegramRoleScope(item.kind),
          },
        },
        select: { chatId: true, account: true },
      });
      if (
        link?.chatId &&
        telegramText[item.kind] &&
        !(
          item.kind === "REMINDER" &&
          Date.now() - item.createdAt.getTime() > 3 * minute
        )
      ) {
        const message = await this.noticeText(item.kind, item.eventKey, link.account);
        const [title, button] = telegramPresentation[item.kind];
        if (message && !(await this.send(
          link.chatId, telegramMessage(title, message), button, item.path,
        ))) continue;
      }
      await this.db.telegramNotice.updateMany({
        where: { id: item.id, sentAt: null },
        data: { sentAt: new Date() },
      });
    }
  }

  private async noticeText(kind: keyof typeof telegramText, eventKey: string, account: Account) {
    if (kind === "REMINDER") {
      const [, id, original, start] = eventKey.split("@");
      const date = new Date(start ?? "");
      if (!account.cabinetId || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now())
        return null;
      const cabinetId = account.cabinetId;
      const occurrences = await this.calendar.list(account, date, new Date(date.getTime() + 1));
      const occurrence = occurrences.find(({ key }) => key === `${id}@${original}`);
      if (!occurrence) return null;
      const { lesson } = occurrence;
      const group = lesson.kind === "group" && lesson.recipient
        ? await this.db.studyGroup.findFirst({
            where: { id: lesson.recipient, cabinetId },
            select: { name: true, subject: true, course: true },
          })
        : null;
      const people = account.role === "STUDENT"
        ? (await this.db.account.findMany({
            where: { cabinetId, role: "TUTOR", enabled: true },
            orderBy: { name: "asc" },
            select: { name: true },
          })).map(({ name }) => name)
        : lesson.kind === "student" && lesson.recipient
          ? (await this.db.account.findMany({
              where: { id: lesson.recipient, cabinetId, role: "STUDENT" },
              select: { name: true },
            })).map(({ name }) => name)
          : [];
      const offset = account.utcOffsetMinutes;
      const end = new Date(date.getTime() + lesson.duration * minute);
      const sign = offset < 0 ? "−" : "+";
      const offsetHours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
      const offsetMinutes = String(Math.abs(offset) % 60).padStart(2, "0");
      return [
        `Тема: ${lesson.title}`,
        `Дата: ${telegramDate(date, offset, true)}`,
        `Время: ${telegramDate(date, offset)}–${telegramDate(end, offset)} (UTC${sign}${offsetHours}:${offsetMinutes})`,
        `Длительность: ${lesson.duration} мин`,
        ...(lesson.kind === "student" ? ["Формат: индивидуальное занятие"] : []),
        ...(lesson.kind === "group" ? ["Формат: групповое занятие"] : []),
        ...(group ? [`Группа: ${group.name}`, `Предмет: ${group.subject}`, `Курс: ${group.course}`] : []),
        ...(people.length ? [`${account.role === "STUDENT" ? "Репетитор" : "Ученик"}: ${people.join(", ")}`] : []),
      ];
    }
    if ((kind === "ASSIGNED" || kind === "SUBMITTED" || kind === "REVIEWED") && account.cabinetId) {
      const id = eventKey.split("@")[1];
      if (id && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) {
        const delivery = await this.db.workDelivery.findFirst({
          where: {
            id,
            cabinetId: account.cabinetId,
            ...(account.role === "STUDENT" ? { studentId: account.id } : {}),
          },
          select: {
            assignment: { select: { title: true, courseTitle: true, purpose: true } },
            student: { select: { account: { select: { name: true } } } },
          },
        });
        if (delivery) {
          const { assignment, student } = delivery;
          return [
            kind === "ASSIGNED" && assignment.purpose === "CORRECTION"
              ? "Вам назначили работу над ошибками."
              : telegramText[kind],
            `Работа: ${assignment.title}`,
            ...(assignment.courseTitle ? [`Курс: ${assignment.courseTitle}`] : []),
            ...(kind === "SUBMITTED" ? [`Ученик: ${student.account.name}`] : []),
          ];
        }
      }
    }
    return [telegramText[kind]];
  }

  private async send(chatId: string, text: string, button: string, path: string) {
    try {
      const origin = new URL(process.env.APP_ORIGIN ?? "");
      const address = new URL(path, origin);
      if (address.origin !== origin.origin) return false;
      const result = await fetch(
        "https://api.telegram.org/bot" +
          process.env.TELEGRAM_BOT_TOKEN +
          "/sendMessage",
        {
          method: "POST",
          signal: AbortSignal.timeout(5000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: "HTML",
            reply_markup: { inline_keyboard: [[{ text: button, url: address.href }]] },
            link_preview_options: { is_disabled: true },
          }),
        },
      );
      return result.ok;
    } catch {
      return false;
    }
  }
}
