import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { field, sessionToken } from "../auth/session-http.js";
import { CalendarService } from "./calendar.service.js";

function timestamp(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T[^Z]+Z$/.test(value))
    throw new BadRequestException("Укажите дату и время");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()))
    throw new BadRequestException("Некорректная дата");
  return date;
}

function record(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new BadRequestException("Ожидается объект JSON");
  return body as Record<string, unknown>;
}

function input(body: unknown) {
  const { kind, recipient, start, duration, weekly } = record(body);
  if (kind !== "student" && kind !== "group" && kind !== "trial")
    throw new BadRequestException("Выберите тип занятия");
  if (
    typeof duration !== "number" ||
    !Number.isInteger(duration) ||
    duration < 15 ||
    duration > 360 ||
    typeof weekly !== "boolean"
  ) {
    throw new BadRequestException(
      "Некорректная длительность или повтор занятия",
    );
  }
  const recipientId = kind === "trial" ? null : recipient;
  if (
    recipientId !== null &&
    (typeof recipientId !== "string" ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(recipientId))
  ) {
    throw new BadRequestException("Выберите ученика или группу");
  }
  if (kind !== "trial" && !recipientId)
    throw new BadRequestException("Укажите участника");
  return {
    title: field(body, "title", 1, 160),
    startsAt: timestamp(start),
    duration,
    weekly,
    kind: (kind === "student"
      ? "STUDENT"
      : kind === "group"
        ? "GROUP"
        : "TRIAL") as "STUDENT" | "GROUP" | "TRIAL",
    recipientId: recipientId as string | null,
  };
}

@Controller("calendar")
export class CalendarController {
  constructor(
    private readonly auth: AuthService,
    private readonly calendar: CalendarService,
  ) {}

  @Get()
  async list(
    @Req() request: Request,
    @Query("from") from: string,
    @Query("to") to: string,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    return this.calendar.list(account, timestamp(from), timestamp(to));
  }

  @Post("lessons")
  async create(@Req() request: Request, @Body() body: unknown) {
    return this.calendar.create(
      await this.auth.tutorCabinet(sessionToken(request)),
      input(body),
    );
  }

  @Post("students/:id/cancel")
  async cancelStudentLessons(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    return this.calendar.cancelForStudent(cabinetId, id);
  }

  @Get("students/:id/packages")
  async packages(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const token = sessionToken(request);
    const cabinetId = await this.auth.tutorCabinet(token);
    return this.calendar.packages(await this.auth.authenticate(token), cabinetId, id);
  }

  @Post("students/:id/packages")
  async addPackage(
    @Req() request: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown,
  ) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const { lessonCount, priceKopecks } = record(body);
    if (typeof lessonCount !== "number" || !Number.isInteger(lessonCount) ||
        lessonCount < 1 || lessonCount > 1000)
      throw new BadRequestException("Укажите от 1 до 1000 занятий");
    if (typeof priceKopecks !== "number" || !Number.isInteger(priceKopecks) ||
        priceKopecks < 1 || priceKopecks > 2_147_483_647)
      throw new BadRequestException("Укажите корректную стоимость пакета");
    return this.calendar.addPackage(cabinetId, id, lessonCount, priceKopecks);
  }

  @Put("lessons/:id")
  async update(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const { originalAt } = record(body);
    return this.calendar.update(
      cabinetId,
      id,
      input(body),
      originalAt ? timestamp(originalAt) : undefined,
    );
  }

  @Post("lessons/:id/cancel")
  async cancel(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const { originalAt } = record(body);
    return this.calendar.cancel(
      cabinetId,
      id,
      originalAt ? timestamp(originalAt) : undefined,
    );
  }
}
