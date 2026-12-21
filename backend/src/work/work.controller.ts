import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "../auth/auth.service.js";
import { field, sessionToken } from "../auth/session-http.js";
import { WorkService } from "./work.service.js";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function object(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new BadRequestException("Ожидается объект JSON");
  return body as Record<string, unknown>;
}

function ids(input: unknown) {
  if (
    !Array.isArray(input) ||
    input.length > 100 ||
    input.some((id) => typeof id !== "string" || !uuid.test(id))
  ) {
    throw new BadRequestException("Некорректные получатели");
  }
  return [...new Set<string>(input)];
}

function positiveVersion(input: unknown) {
  if (
    typeof input !== "number" ||
    !Number.isSafeInteger(input) ||
    input < 1 ||
    input > 2_147_483_646
  )
    throw new BadRequestException("Некорректная версия работы");
  return input;
}

@Controller("work")
export class WorkController {
  constructor(
    private readonly auth: AuthService,
    private readonly work: WorkService,
  ) {}

  private tutor(request: Request) {
    return this.auth.tutorCabinet(sessionToken(request));
  }

  @Get("templates")
  async templates(@Req() request: Request) {
    return this.work.templates(await this.tutor(request));
  }

  @Get("deliveries")
  async list(@Req() request: Request) {
    return this.work.deliveries(await this.tutor(request));
  }

  @Post("assignments")
  async issue(@Req() request: Request, @Body() body: unknown) {
    const cabinet = await this.tutor(request);
    const { testId, studentIds, groupIds, dueAt, timed } = object(body);
    if (
      typeof testId !== "string" ||
      !uuid.test(testId) ||
      typeof timed !== "boolean"
    ) {
      throw new BadRequestException("Укажите пробник и режим выполнения");
    }
    const deadline =
      typeof dueAt === "string" && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(dueAt)
        ? new Date(dueAt)
        : null;
    if (
      dueAt !== null &&
      (!deadline ||
        !Number.isFinite(deadline.getTime()) ||
        deadline.getTime() <= Date.now())
    ) {
      throw new BadRequestException("Срок сдачи должен быть в будущем");
    }
    return this.work.issue(cabinet, {
      testId,
      studentIds: ids(studentIds),
      groupIds: ids(groupIds),
      dueAt: deadline,
      timed,
    });
  }

  @Get("deliveries/:id")
  async teacherDetail(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.work.teacherDetail(await this.tutor(request), id);
  }

  @Put("deliveries/:id/review")
  async review(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinet = await this.tutor(request);
    const { score, version, points } = object(body);
    if (typeof score !== "number" || !Number.isInteger(score))
      throw new BadRequestException("Укажите целый балл");
    return this.work.review(cabinet, id, {
      version: positiveVersion(version),
      score,
      points,
      feedback: field(body, "feedback", 0, 4000),
    });
  }

  @Post("deliveries/:id/grade-suggestion")
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async gradeSuggestion(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinetId = await this.tutor(request);
    const { position } = object(body);
    if (
      typeof position !== "number" ||
      !Number.isInteger(position) ||
      position < 0 ||
      position >= 100
    )
      throw new BadRequestException("Выберите номер вопроса");
    return this.work.suggestGrade(cabinetId, id, position);
  }

  @Post("deliveries/:id/retake")
  async retake(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinetId = await this.tutor(request);
    const { positions, correction } = object(body);
    if (
      (correction !== undefined && typeof correction !== "boolean") ||
      !Array.isArray(positions) ||
      (correction === true && !positions.length) ||
      positions.length > 100 ||
      positions.some(
        (value) => !Number.isInteger(value) || value < 0 || value >= 100,
      )
    ) {
      throw new BadRequestException("Выберите вопросы для повторения");
    }
    return this.work.retake(
      cabinetId,
      id,
      [...new Set<number>(positions)].sort((left, right) => left - right),
      correction === true,
    );
  }

  @Post("student/:id/correction")
  async correct(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.work.correct(
      await this.auth.authenticate(sessionToken(request)),
      id,
    );
  }

  @Get("family")
  async family(@Req() request: Request) {
    return this.work.family(
      await this.auth.authenticate(sessionToken(request)),
    );
  }

  @Get("student/:id")
  async studentDetail(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.work.studentDetail(
      await this.auth.authenticate(sessionToken(request)),
      id,
    );
  }

  @Post("student/:id/start")
  @HttpCode(200)
  async start(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    return this.work.start(
      await this.auth.authenticate(sessionToken(request)),
      id,
    );
  }

  @Put("student/:id/draft")
  async draft(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const { answers, version } = object(body);
    return this.work.studentSave(
      await this.auth.authenticate(sessionToken(request)),
      id,
      { answers, version: positiveVersion(version) },
      false,
    );
  }

  @Post("student/:id/submit")
  @HttpCode(200)
  async submit(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const { answers, version } = object(body);
    return this.work.studentSave(
      await this.auth.authenticate(sessionToken(request)),
      id,
      { answers, version: positiveVersion(version) },
      true,
    );
  }
}
