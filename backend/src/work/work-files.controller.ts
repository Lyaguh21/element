import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  StreamableFile,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { sessionToken } from "../auth/session-http.js";
import { Database } from "../database.js";
import type { Account, Prisma } from "../generated/prisma/client.js";
import type { DraftQuestion } from "../learning/import-contracts.js";

export const maxWorkFileBytes = 15 * 1024 * 1024;

const metadata = {
  id: true,
  name: true,
  mime: true,
  size: true,
  position: true,
} as const;

function mimetype(file: Buffer) {
  if (file.length < 12 || file.length > maxWorkFileBytes)
    throw new BadRequestException("Файл должен занимать до 15 МБ");
  if (file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    return "image/jpeg";
  if (
    file
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return "image/png";
  if (
    file.toString("ascii", 0, 4) === "RIFF" &&
    file.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  if (file.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  throw new BadRequestException("Выберите JPEG, PNG, WebP или PDF");
}

function fileName(value: unknown) {
  if (typeof value !== "string")
    throw new BadRequestException("Укажите имя файла");
  const name = value
    .trim()
    .replace(/[\u0000-\u001f\u007f/\\\u202a-\u202e\u2066-\u2069]/gu, "");
  if (!name || name.length > 180)
    throw new BadRequestException("Некорректное имя файла");
  return name;
}

function stage(
  assignment: { dueAt: Date | null; durationMinutes: number | null },
  startedAt: Date,
) {
  return Math.min(
    assignment.dueAt?.getTime() ?? Infinity,
    assignment.durationMinutes
      ? startedAt.getTime() + assignment.durationMinutes * 60_000
      : Infinity,
  );
}

@Controller("work")
export class WorkFilesController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: Database,
  ) {}

  private async find(
    tx: Prisma.TransactionClient,
    account: Account,
    id: string,
    role: "TUTOR" | "STUDENT",
  ) {
    if (
      account.role !== role ||
      !account.cabinetId ||
      account.mustChangePassword
    )
      throw new ForbiddenException();
    const row = await tx.workDelivery.findFirst({
      where: {
        id,
        cabinetId: account.cabinetId,
        ...(role === "STUDENT" && {
          studentId: account.id,
          student: { archived: false },
        }),
      },
      include: {
        assignment: {
          select: { dueAt: true, durationMinutes: true, questions: true },
        },
      },
    });
    if (!row) throw new NotFoundException("Работа не найдена");
    return row;
  }

  private async get(request: Request, id: string, role: "TUTOR" | "STUDENT") {
    const account = await this.auth.authenticate(sessionToken(request));
    const row = await this.find(this.db, account, id, role);
    if (
      !row.startedAt ||
      (role === "TUTOR" && !row.submittedAt) ||
      (role === "STUDENT" &&
        row.submittedAt &&
        row.assignment.durationMinutes &&
        !row.reviewedAt)
    ) {
      throw new ForbiddenException("Файлы этой работы пока недоступны");
    }
    return row;
  }

  private async editable(
    tx: Prisma.TransactionClient,
    account: Account,
    id: string,
  ) {
    if (
      account.role !== "STUDENT" ||
      !account.cabinetId ||
      account.mustChangePassword
    )
      throw new ForbiddenException();
    await tx.$queryRaw`
      SELECT id FROM "WorkDelivery" WHERE id=${id}::uuid AND "cabinetId"=${account.cabinetId}::uuid
        AND "studentId"=${account.id}::uuid FOR UPDATE
    `;
    const row = await this.find(tx, account, id, "STUDENT");
    if (
      !row.startedAt ||
      row.submittedAt ||
      stage(row.assignment, row.startedAt) <= Date.now()
    )
      throw new ConflictException("Работа недоступна для изменения файлов");
    return row;
  }

  @Get("student/:id/files")
  async studentList(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const { cabinetId } = await this.get(request, id, "STUDENT");
    return this.db.workAttachment.findMany({
      where: { cabinetId, deliveryId: id },
      select: metadata,
      orderBy: { createdAt: "asc" },
    });
  }

  @Get("deliveries/:id/files")
  async teacherList(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const { cabinetId } = await this.get(request, id, "TUTOR");
    return this.db.workAttachment.findMany({
      where: { cabinetId, deliveryId: id },
      select: metadata,
      orderBy: { createdAt: "asc" },
    });
  }

  @Post("student/:id/files")
  @Throttle({ default: { limit: 36, ttl: 60_000 } })
  async upload(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Query("name") label: string,
    @Query("position") index: string,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    if (
      !Buffer.isBuffer(body) ||
      typeof index !== "string" ||
      !/^\d{1,2}$/.test(index)
    )
      throw new BadRequestException("Укажите вопрос и файл");
    const mime = mimetype(body);
    const name = fileName(label);
    const position = Number(index);
    return this.db.$transaction(async (tx) => {
      const row = await this.editable(tx, account, id);
      if (
        (row.assignment.questions as DraftQuestion[])[position]?.type !==
        "file_answer"
      )
        throw new BadRequestException("К этому вопросу нельзя приложить файл");
      const where = { cabinetId: row.cabinetId, deliveryId: id, position };
      if ((await tx.workAttachment.count({ where })) >= 10)
        throw new BadRequestException(
          "К одному вопросу можно приложить до 10 файлов",
        );
      return tx.workAttachment.create({
        data: {
          ...where,
          mime,
          name,
          size: body.length,
          contents: Uint8Array.from(body),
        },
        select: metadata,
      });
    });
  }

  @Delete("student/:id/files/:fileId")
  @HttpCode(204)
  async remove(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("fileId", ParseUUIDPipe) fileId: string,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    await this.db.$transaction(async (tx) => {
      const { cabinetId } = await this.editable(tx, account, id);
      await tx.workAttachment.deleteMany({
        where: { id: fileId, cabinetId, deliveryId: id },
      });
    });
  }

  @Get("student/:id/files/:fileId")
  async studentFile(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("fileId", ParseUUIDPipe) fileId: string,
  ) {
    return this.file(request, id, fileId, "STUDENT");
  }

  @Get("deliveries/:id/files/:fileId")
  async teacherFile(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("fileId", ParseUUIDPipe) fileId: string,
  ) {
    return this.file(request, id, fileId, "TUTOR");
  }

  private async file(
    request: Request,
    id: string,
    fileId: string,
    role: "TUTOR" | "STUDENT",
  ) {
    const { cabinetId } = await this.get(request, id, role);
    const file = await this.db.workAttachment.findFirst({
      where: { id: fileId, cabinetId, deliveryId: id },
      select: { mime: true, name: true, contents: true },
    });
    if (!file) throw new NotFoundException("Файл не найден");
    const name = encodeURIComponent(
      Buffer.from(file.name).toString("utf8"),
    ).replace(/['()*]/g, (part) => "%" + part.charCodeAt(0).toString(16));
    return new StreamableFile(file.contents, {
      type: file.mime,
      disposition:
        (file.mime.startsWith("image/") ? "inline" : "attachment") +
        `; filename*=UTF-8''${name}`,
    });
  }
}
