import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Delete,
  Patch,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { field, sessionToken } from "../auth/session-http.js";
import { Database } from "../database.js";
import { putObject } from "./bucket.js";
import { randomUUID } from "node:crypto";
import type { Prisma } from "../generated/prisma/client.js";
import {
  validateTestDraft,
  type CourseBundle,
  type CourseNode,
} from "./import-contracts.js";

const projection = {
  isHomework: true,
  hidden: true,
  id: true,
  title: true,
  courseId: true,
  durationMinutes: true,
  availableUntil: true,
  questions: true,
  version: true,
} as const;

@Controller("learning/courses/:courseId/tests")
export class CourseTestsController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: Database,
  ) {}

  private async course(request: Request, courseId: string) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const course = await this.db.course.findFirst({
      where: { cabinetId, id: courseId },
      select: { id: true },
    });
    if (!course) throw new NotFoundException("Курс не найден");
    return course;
  }

  @Get()
  async list(
    @Req() request: Request,
    @Param("courseId", ParseUUIDPipe) courseId: string,
  ) {
    await this.course(request, courseId);
    return this.db.courseTest.findMany({
      where: { courseId, isHomework: false },
      select: {
        id: true,
        title: true,
        durationMinutes: true,
        availableUntil: true,
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });
  }

  @Post()
  async create(
    @Req() request: Request,
    @Param("courseId", ParseUUIDPipe) courseId: string,
    @Body() body: unknown,
  ) {
    await this.course(request, courseId);
    return this.db.courseTest.create({
      data: { courseId, title: field(body, "title", 1, 160), questions: [] },
      select: projection,
    });
  }

  @Get(":id")
  async get(
    @Req() request: Request,
    @Param("courseId", ParseUUIDPipe) courseId: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    await this.course(request, courseId);
    const draft = await this.db.courseTest.findFirst({
      where: { courseId, id },
      select: projection,
    });
    if (!draft) throw new NotFoundException("Пробник не найден");
    return draft;
  }

  @Patch(":id/visibility")
  async visibility(
    @Req() request: Request,
    @Param("courseId", ParseUUIDPipe) courseId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body("hidden") hidden: unknown,
  ) {
    await this.course(request, courseId);
    if (typeof hidden !== "boolean")
      throw new BadRequestException("Укажите видимость задания");
    const [test] = await this.db.courseTest.updateManyAndReturn({
      where: { courseId, id, isHomework: true },
      data: { hidden },
      select: projection,
    });
    if (!test) throw new NotFoundException("Домашнее задание не найдено");
    return test;
  }

  @Delete(":id")
  async remove(
    @Req() request: Request,
    @Param("courseId", ParseUUIDPipe) courseId: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    await this.course(request, courseId);
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Course" WHERE id = ${courseId}::uuid FOR UPDATE`;
      const course = await tx.course.findUnique({
        where: { id: courseId },
        select: { outline: true },
      });
      if (!course) throw new NotFoundException("Курс не найден");
      const deleted = await tx.courseTest.deleteMany({
        where: { courseId, id, isHomework: true },
      });
      if (!deleted.count)
        throw new NotFoundException("Домашнее задание не найдено");
      const outline = course.outline as CourseBundle;
      function unlink(nodes: CourseNode[]) {
        for (const node of nodes) {
          if (node.type === "folder") unlink(node.children);
          else {
            if (node.homeworkId === id) delete node.homeworkId;
            if (node.homeworkIds?.includes(id))
              node.homeworkIds = node.homeworkIds.filter((key) => key !== id);
          }
        }
      }
      for (const section of outline.sections) unlink(section.children);
      await tx.course.update({
        where: { id: courseId },
        data: {
          outline: outline as Prisma.InputJsonValue,
          version: { increment: 1 },
        },
      });
      return { id };
    });
  }

  @Put(":id")
  async update(
    @Req() request: Request,
    @Param("courseId", ParseUUIDPipe) courseId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    await this.get(request, courseId, id);
    const title = field(body, "title", 1, 160);
    const { version, durationMinutes, availableUntil, questions } =
      body as Record<string, unknown>;
    if (
      typeof version !== "number" ||
      !Number.isInteger(version) ||
      version < 1 ||
      version > 2_147_483_646
    ) {
      throw new BadRequestException("Укажите версию пробника");
    }
    if (
      typeof durationMinutes !== "number" ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 0 ||
      durationMinutes > 180 ||
      durationMinutes % 5 !== 0
    ) {
      throw new BadRequestException(
        "Выберите «Без времени» или от 5 до 180 минут с шагом 5",
      );
    }
    const date = availableUntil === null ? null : parseDate(availableUntil);
    const result = validateTestDraft({ questions });
    if (!result.value)
      throw new UnprocessableEntityException({
        message: "Проверьте вопросы и ответы",
        issues: result.issues,
      });
    await putObject(
      "courses/" + courseId + "/drafts/" + id + "/" + randomUUID() + ".json",
      Buffer.from(
        JSON.stringify({
          title,
          durationMinutes,
          availableUntil: date,
          questions: result.value.questions,
        }),
      ),
    );
    const drafts = await this.db.courseTest.updateManyAndReturn({
      where: { courseId, id, version },
      data: {
        title,
        durationMinutes,
        availableUntil: date,
        questions: result.value.questions,
        version: { increment: 1 },
      },
      select: projection,
    });
    if (!drafts.length)
      throw new ConflictException(
        "Пробник уже изменился. Откройте актуальную версию.",
      );
    return drafts[0];
  }
}

function parseDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new BadRequestException("Укажите дату в формате ГГГГ-ММ-ДД");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  )
    throw new BadRequestException("Некорректная дата");
  return date;
}
