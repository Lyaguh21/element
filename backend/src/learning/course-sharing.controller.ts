import { serveAsset } from "./bucket.js";
import {
  homeworkDeadline,
  workIds,
  lessonDone,
  validateTestDraft,
} from "./import-contracts.js";
import {
  Post,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { sessionToken } from "../auth/session-http.js";
import { Database } from "../database.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { CourseBundle, CourseNode } from "./import-contracts.js";

function versioned(body: unknown) {
  if (
    !body ||
    typeof body !== "object" ||
    !("version" in body) ||
    typeof body.version !== "number" ||
    !Number.isInteger(body.version) ||
    body.version < 1 ||
    body.version >= 2_147_483_647
  ) {
    throw new BadRequestException("Укажите версию курса");
  }
  return body as Record<string, unknown> & { version: number };
}

function lessons(outline: unknown) {
  const items: Extract<CourseNode, { type: "lesson" }>[] = [];
  function walk(nodes: CourseNode[], prefix: string) {
    nodes.forEach((node, i) => {
      if (node.type === "folder") walk(node.children, prefix + "." + i);
      else {
        node.lessonId ??= prefix + "." + i;
        node.materials = node.materials.filter((file) => !file.hidden);
        items.push(node);
      }
    });
  }
  (outline as CourseBundle).sections.forEach((section, i) =>
    walk(section.children, String(i)),
  );
  return items;
}

function availableFiles(nodes: CourseNode[]): string[] {
  return nodes.flatMap((node) =>
    node.type === "folder"
      ? availableFiles(node.children)
      : node.materials
          .filter((file) => !file.hidden)
          .flatMap((material) =>
            material.type === "file"
              ? [material.path]
              : material.sourcePath
                ? [material.sourcePath]
                : [],
          ),
  );
}

@Controller("learning")
export class CourseSharingController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: Database,
  ) {}

  @Put("courses/:id/enrollment")
  async enroll(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const { version, studentIds } = versioned(body);
    if (
      !Array.isArray(studentIds) ||
      studentIds.length > 150 ||
      studentIds.some(
        (student) =>
          typeof student !== "string" ||
          !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(student),
      )
    ) {
      throw new BadRequestException("Некорректный список участников курса");
    }
    const ids = [...new Set<string>(studentIds)];
    const nextVersion = await this.db.$transaction(async (tx) => {
      const current = await tx.course.findFirst({
        where: { cabinetId, id },
        select: { id: true },
      });
      if (!current) throw new NotFoundException("Курс не найден");
      const changed = await tx.course.updateMany({
        where: { cabinetId, id, version },
        data: { version: { increment: 1 } },
      });
      if (!changed.count)
        throw new ConflictException("Курс был изменён. Обновите страницу.");
      const valid = await tx.studentProfile.count({
        where: {
          cabinetId,
          id: { in: ids },
          OR: [
            { archived: false },
            { enrollments: { some: { courseId: id } } },
          ],
        },
      });
      if (valid !== ids.length)
        throw new BadRequestException(
          "Участники должны быть активными учениками вашего кабинета",
        );
      await tx.courseEnrollment.deleteMany({
        where: { courseId: id, cabinetId, studentId: { notIn: ids } },
      });
      if (ids.length)
        await tx.courseEnrollment.createMany({
          data: ids.map((studentId) => ({
            courseId: id,
            cabinetId,
            studentId,
          })),
          skipDuplicates: true,
        });
      return version + 1;
    });
    return { version: nextVersion, studentIds: ids };
  }

  private async student(request: Request) {
    const account = await this.auth.authenticate(sessionToken(request));
    if (
      account.role !== "STUDENT" ||
      account.mustChangePassword ||
      !account.cabinetId
    )
      throw new ForbiddenException();
    return {
      cabinetId: account.cabinetId,
      enrollments: {
        some: { studentId: account.id, student: { archived: false } },
      },
    } satisfies Prisma.CourseWhereInput;
  }

  private async progressData(courseId: string, studentId?: string) {
    const tests = await this.db.courseTest.findMany({
      where: { courseId, isHomework: true, hidden: false },
      select: { id: true, title: true, questions: true },
    });
    const ready = new Map(
      tests
        .filter((t) => Array.isArray(t.questions) && t.questions.length)
        .map((t) => [t.id, t.title]),
    );
    const submitted = new Map<string, Set<string>>();
    if (ready.size) {
      const rows = await this.db.workDelivery.findMany({
        where: {
          studentId,
          homeworkId: { in: [...ready.keys()] },
          submittedAt: { not: null },
        },
        select: { studentId: true, homeworkId: true },
      });
      for (const row of rows) {
        const ids = submitted.get(row.studentId) ?? new Set<string>();
        ids.add(row.homeworkId!);
        submitted.set(row.studentId, ids);
      }
    }
    function completedIds(
      items: ReturnType<typeof lessons>,
      student: string,
      manual: string[],
    ) {
      const ids = submitted.get(student) ?? new Set<string>();
      return items
        .filter((item) =>
          lessonDone(
            item.lessonId!,
            workIds(item).filter((key) => ready.has(key)),
            manual,
            ids,
          ),
        )
        .map((item) => item.lessonId!);
    }
    return { ready, completedIds };
  }
  @Get("courses/:id/progress")
  async progress(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const course = await this.db.course.findFirst({
      where: { id, cabinetId },
      select: {
        outline: true,
        enrollments: {
          select: { studentId: true, completed: true, lastActivity: true },
        },
      },
    });
    if (!course) throw new NotFoundException();
    const ids = lessons(course.outline);
    const { completedIds } = await this.progressData(id);
    return course.enrollments.map((row) => ({
      studentId: row.studentId,
      lastActivity: row.lastActivity,
      total: ids.length,
      done: completedIds(ids, row.studentId, row.completed).length,
    }));
  }

  @Post("student/courses/:id/lessons/:key")
  async activity(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("key") key: string,
    @Body() body: unknown,
  ) {
    const where = await this.student(request);
    const studentId = where.enrollments.some.studentId;
    const course = await this.db.course.findFirst({
      where: { ...where, id },
      select: { outline: true },
    });
    const lesson =
      course && lessons(course.outline).find((item) => item.lessonId === key);
    if (!lesson) throw new NotFoundException();
    const complete =
      body &&
      typeof body === "object" &&
      "complete" in body &&
      body.complete === true;
    if (complete && workIds(lesson).length) {
      const { ready } = await this.progressData(id, studentId);
      if (workIds(lesson).some((key) => ready.has(key)))
        throw new BadRequestException("Сдайте домашнее задание урока");
    }
    await this.db.courseEnrollment.updateMany({
      where: {
        courseId: id,
        studentId,
        ...(complete ? { NOT: { completed: { has: key } } } : {}),
      },
      data: {
        lastActivity: new Date(),
        ...(complete ? { completed: { push: key } } : {}),
      },
    });
    return { ok: true };
  }

  @Get("student/courses")
  async list(@Req() request: Request) {
    return this.db.course.findMany({
      where: await this.student(request),
      select: { id: true, title: true, subject: true, direction: true },
      orderBy: { title: "asc" },
    });
  }

  @Get("student/courses/:id")
  async detail(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const where = await this.student(request);
    const course = await this.db.course.findFirst({
      where: { ...where, id },
      select: {
        id: true,
        title: true,
        subject: true,
        direction: true,
        outline: true,
        enrollments: {
          where: { studentId: where.enrollments.some.studentId },
          select: { completed: true },
        },
      },
    });
    if (!course?.outline) throw new NotFoundException("Курс не найден");
    const { outline, enrollments, ...metadata } = course;
    const items = lessons(outline);
    const { ready, completedIds } = await this.progressData(
      id,
      where.enrollments.some.studentId,
    );
    const completed = completedIds(
      items,
      where.enrollments.some.studentId,
      enrollments[0].completed,
    );
    for (const item of items) {
      const works = workIds(item)
        .filter((id) => ready.has(id))
        .map((id) => ({ id, title: ready.get(id) }));
      delete item.homeworkId;
      delete item.homeworkIds;
      Object.assign(item, { works });
    }
    return {
      ...metadata,
      completed,
      outline: { sections: (outline as CourseBundle).sections },
    };
  }

  @Post("student/courses/:id/homework/:testId")
  async homework(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("testId", ParseUUIDPipe) testId: string,
  ) {
    const where = await this.student(request);
    const studentId = where.enrollments.some.studentId;
    const course = await this.db.course.findFirst({
      where: { ...where, id },
      select: { title: true, outline: true },
    });
    const outline = course?.outline as
      | Pick<CourseBundle, "sections">
      | undefined;
    function contains(nodes: CourseNode[]): boolean {
      return nodes.some((node) =>
        node.type === "folder"
          ? contains(node.children)
          : workIds(node).includes(testId),
      );
    }
    if (
      !course ||
      !outline?.sections.some((section) => contains(section.children))
    )
      throw new NotFoundException("ДЗ не найдено");
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "CourseTest" WHERE id = ${testId}::uuid AND "courseId" = ${id}::uuid FOR UPDATE`;
      const existing = await tx.workDelivery.findFirst({
        where: { homeworkId: testId, studentId },
        select: { id: true },
      });
      if (existing) return existing;
      const test = await tx.courseTest.findFirst({
        where: { id: testId, courseId: id, isHomework: true, hidden: false },
      });
      const draft = validateTestDraft({ questions: test?.questions }).value;
      if (!test || !draft)
        throw new BadRequestException("Преподаватель ещё не подготовил ДЗ");
      const cabinetId = where.cabinetId;
      const dueAt = homeworkDeadline(test.availableUntil);
      if (dueAt && dueAt.getTime() < Date.now())
        throw new BadRequestException("Срок сдачи задания истёк");
      const assignment = await tx.workAssignment.create({
        data: {
          cabinetId,
          title: test.title,
          dueAt,
          courseTitle: course.title,
          durationMinutes: test.durationMinutes || null,
          questions: draft.questions,
        },
      });
      return tx.workDelivery.create({
        data: {
          homeworkId: testId,
          cabinetId,
          assignmentId: assignment.id,
          studentId,
          answers: draft.questions.map(() => null),
        },
        select: { id: true },
      });
    });
  }

  @Get("student/courses/:id/assets")
  async download(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("path") path: string,
    @Query("view") view?: string,
  ) {
    if (typeof path !== "string" || !path || path.length > 500)
      throw new BadRequestException("Укажите путь файла");
    const where = await this.student(request);
    const course = await this.db.course.findFirst({
      where: { ...where, id },
      select: { outline: true },
    });
    const outline = course?.outline as
      | Pick<CourseBundle, "sections">
      | undefined;
    if (
      !outline?.sections.some(({ children }) =>
        availableFiles(children).includes(path),
      )
    )
      throw new NotFoundException("Файл курса не найден");
    const asset = await this.db.courseAsset.findFirst({
      where: { courseId: id, path, course: where },
      select: { contents: true, objectKey: true },
    });
    if (!asset) throw new NotFoundException("Файл курса не найден");
    return serveAsset(asset, path, view);
  }
}
