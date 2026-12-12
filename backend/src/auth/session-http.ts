import { BadRequestException } from "@nestjs/common";
import type { Request } from "express";

const secure = process.env.NODE_ENV === "production";
export const cookieName = secure ? "__Host-element-session" : "element-session";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure,
  path: "/",
};

export function sessionToken(request: Request) {
  const prefix = `${cookieName}=`;
  const values = (request.headers.cookie ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(prefix));
  const token =
    values.length === 1 ? values[0].slice(prefix.length) : undefined;
  return token && /^[a-zA-Z0-9_-]{43}$/.test(token) ? token : undefined;
}

export function field(
  body: unknown,
  name: string,
  min: number,
  max: number,
  trim = true,
) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new BadRequestException("Ожидается объект JSON");
  const value = (body as Record<string, unknown>)[name];
  if (typeof value !== "string")
    throw new BadRequestException(`Некорректное поле: ${name}`);
  const normalized = trim ? value.trim() : value;
  if (normalized.length < min || normalized.length > max)
    throw new BadRequestException(`Некорректная длина поля: ${name}`);
  return normalized;
}
