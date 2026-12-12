import { BadRequestException } from "@nestjs/common";
import { field } from "../auth/session-http.js";
import { normalizeLogin } from "../auth/credentials.js";

function integer(body: unknown, name: string, low: number, high: number) {
  const value = field(body, name, 1, 3);
  if (!/^\d+$/.test(value) || Number(value) < low || Number(value) > high) {
    throw new BadRequestException(`Некорректное поле: ${name}`);
  }
  return Number(value);
}

function telegram(body: unknown, name: string) {
  const value = field(body, name, 0, 180);
  if (value && !/^https:\/\/t\.me\/[a-z0-9_]+\/?$/i.test(value))
    throw new BadRequestException(
      "Укажите ссылку Telegram вида https://t.me/username",
    );
  return value;
}

export function studentInput(body: unknown) {
  const price = field(body, "price", 0, 10).replace(",", ".");
  if (price && !/^\d{1,7}(?:\.\d{1,2})?$/.test(price))
    throw new BadRequestException("Некорректная цена занятия");
  const [rubles, kopecks = ""] = price.split(".");
  const format = field(body, "format", 1, 40);
  if (format !== "Индивидуально" && format !== "Групповое")
    throw new BadRequestException("Выберите формат занятий");
  const parent = field(body, "parent", 0, 120);
  const parentPhone = field(body, "parentPhone", 0, 40);
  const parentTelegram = telegram(body, "parentTelegram");
  if (!parent && (parentPhone || parentTelegram))
    throw new BadRequestException(
      "Укажите имя родителя для его контактных данных",
    );

  const extra = body as Record<string, unknown>;
  const requested = "login" in extra ? field(body, "login", 0, 64) : "";
  let login = "";
  if (requested) {
    try {
      login = normalizeLogin(requested);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }
  return {
    name: field(body, "name", 1, 120),
    parent,
    login,
    phone: field(body, "phone", 0, 40),
    telegram: telegram(body, "telegram"),
    parentPhone,
    parentTelegram,
    subject: field(body, "subject", 1, 80),
    course: field(body, "course", 1, 80),
    priceKopecks: price
      ? Number(rubles) * 100 + Number(kopecks.padEnd(2, "0"))
      : null,
    grade: integer(body, "grade", 1, 11),
    duration: integer(body, "duration", 15, 360),
    notes: "notes" in extra ? field(body, "notes", 0, 4000) : "",
    format:
      format === "Индивидуально" ? ("INDIVIDUAL" as const) : ("GROUP" as const),
  };
}

export function groupInput(body: unknown) {
  const name = field(body, "name", 1, 10);
  const subject = field(body, "subject", 1, 80);
  const course = field(body, "course", 1, 80);
  const members = (body as Record<string, unknown>).memberIds;
  if (
    !Array.isArray(members) ||
    members.length > 100 ||
    members.some(
      (id) =>
        typeof id !== "string" ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id),
    )
  ) {
    throw new BadRequestException("Список участников группы некорректен");
  }
  return { name, subject, course, memberIds: [...new Set<string>(members)] };
}
