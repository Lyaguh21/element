import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { sessionToken } from "../auth/session-http.js";
import { FinanceService } from "./finance.service.js";
import type { Operation } from "./finance.service.js";

function timestamp(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
  )
    throw new BadRequestException("Некорректная дата");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value)
    throw new BadRequestException("Некорректная дата");
  return date;
}

function uuid(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  )
    throw new BadRequestException("Некорректный идентификатор");
  return value;
}

function operation({
  action,
  value,
  paidAt,
  payer,
}: Record<string, unknown>): Operation {
  if (
    action === "attendance" &&
    (value === "PRESENT" ||
      value === "ABSENT" ||
      value === "EXCUSED" ||
      value === null)
  )
    return { action, value };
  if (action === "report" || action === "reject") return { action };
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 999_999_999
  ) {
    if (action === "charge") return { action, value };
    if (
      action === "payment" &&
      typeof payer === "string" &&
      payer.length <= 120
    ) {
      const date = timestamp(paidAt);
      if (date.getTime() > Date.now())
        throw new BadRequestException("Дата оплаты в будущем");
      return { action, value, paidAt: date, payer: payer.trim() };
    }
  }
  throw new BadRequestException("Некорректные данные учёта");
}

@Controller("finance")
export class FinanceController {
  constructor(
    private readonly auth: AuthService,
    private readonly finance: FinanceService,
  ) {}

  @Get()
  async list(
    @Req() request: Request,
    @Query("from") from: string,
    @Query("to") to: string,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    return this.finance.list(account, timestamp(from), timestamp(to));
  }

  @Put("lesson")
  async save(@Req() request: Request, @Body() body: unknown) {
    const account = await this.auth.authenticate(sessionToken(request));
    if (!body || typeof body !== "object")
      throw new BadRequestException("Проверьте данные");
    const data = body as Record<string, unknown>;
    if (
      typeof data.version !== "number" ||
      !Number.isInteger(data.version) ||
      data.version < 0 ||
      data.version > 2_147_483_646
    ) {
      throw new BadRequestException("Некорректная версия записи");
    }
    return this.finance.save(
      account,
      uuid(data.studentId),
      uuid(data.lessonId),
      timestamp(data.originalAt),
      timestamp(data.date),
      data.version,
      operation(data),
    );
  }

  @Post("transfer")
  async transfer(@Req() request: Request, @Body() body: unknown) {
    const account = await this.auth.authenticate(sessionToken(request));
    if (!body || typeof body !== "object")
      throw new BadRequestException("Проверьте данные перевода");
    const { studentId, amount, from, to, allocations, paidAt } = body as Record<
      string,
      unknown
    >;
    if (
      typeof amount !== "number" ||
      !Number.isInteger(amount) ||
      amount <= 0 ||
      amount > 999_999_999
    ) {
      throw new BadRequestException("Укажите корректную сумму перевода");
    }
    const date = paidAt === undefined ? new Date() : timestamp(paidAt);
    if (date.getTime() > Date.now())
      throw new BadRequestException("Дата перевода не может быть в будущем");
    const selected = new Map<string, number>();
    if (allocations !== undefined) {
      if (!Array.isArray(allocations) || !allocations.length)
        throw new BadRequestException("Выберите занятия");
      let total = 0;
      for (const entry of allocations) {
        if (
          !entry ||
          typeof entry.id !== "string" ||
          selected.has(entry.id) ||
          !Number.isSafeInteger(entry.amount) ||
          entry.amount <= 0
        )
          throw new BadRequestException("Проверьте распределение перевода");
        selected.set(entry.id, entry.amount);
        total += entry.amount;
      }
      if (total !== amount)
        throw new BadRequestException(
          "Сумма по занятиям не совпадает с переводом",
        );
    }
    return this.finance.allocateTransfer(
      account,
      uuid(studentId),
      amount,
      timestamp(from),
      timestamp(to),
      date,
      allocations === undefined ? undefined : selected,
    );
  }

  @Put("details")
  @HttpCode(204)
  async details(@Req() request: Request, @Body() body: unknown) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const value =
      body && typeof body === "object" && "value" in body ? body.value : null;
    if (typeof value !== "string" || value.length > 800)
      throw new BadRequestException(
        "Реквизиты должны содержать до 800 символов",
      );
    await this.finance.updateDetails(cabinetId, value.trim());
  }
}
