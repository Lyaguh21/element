import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  StreamableFile,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { sessionToken } from "../auth/session-http.js";
import { Database } from "../database.js";
import type { Prisma } from "../generated/prisma/client.js";
import { CourseArchiveError } from "./course-archive.js";
import { readTaskBank } from "./task-bank.js";

const preview = {
  externalId: true,
  subject: true,
  exam: true,
  kind: true,
  topic: true,
  statement: true,
  version: true,
} as const;

@Controller("learning/bank")
export class TaskBankController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: Database,
  ) {}

  private cabinet(request: Request) {
    return this.auth.tutorCabinet(sessionToken(request));
  }

  private async read(body: unknown) {
    try {
      return await readTaskBank(body);
    } catch (error) {
      if (error instanceof CourseArchiveError)
        throw new UnprocessableEntityException({
          message: error.message,
          issues: error.issues,
        });
      throw error;
    }
  }

  @Post("preview")
  @HttpCode(200)
  async preview(@Req() request: Request, @Body() body: unknown) {
    const cabinetId = await this.cabinet(request);
    const { entries, assets } = await this.read(body);
    const replacements = await this.db.bankTask.count({
      where: {
        cabinetId,
        externalId: { in: entries.map((entry) => entry.externalId) },
      },
    });
    return {
      entries: entries.slice(0, 30).map(({ body: _body, ...row }) => row),
      total: entries.length,
      replacements,
      images: assets.length,
    };
  }

  @Post("imports")
  async save(@Req() request: Request, @Body() body: unknown) {
    const cabinetId = await this.cabinet(request);
    const { entries, assets } = await this.read(body);
    return this.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Cabinet" WHERE id=${cabinetId}::uuid FOR UPDATE`;
        const pack = await tx.bankPack.create({
          data: { cabinetId },
          select: { id: true },
        });
        if (assets.length)
          await tx.bankAsset.createMany({
            data: assets.map((asset) => ({
              ...asset,
              cabinetId,
              packId: pack.id,
            })),
          });
        for (const { externalId, body, ...details } of entries) {
          const data = {
            ...details,
            packId: pack.id,
            body: body as Prisma.InputJsonObject,
          };
          await tx.bankTask.upsert({
            where: { cabinetId_externalId: { cabinetId, externalId } },
            create: { externalId, cabinetId, ...data },
            update: { ...data, version: { increment: 1 } },
          });
        }
        await tx.bankPack.deleteMany({
          where: { cabinetId, tasks: { none: {} } },
        });
        return { imported: entries.length, images: assets.length };
      },
      { timeout: 30_000 },
    );
  }

  @Get()
  async list(
    @Req() request: Request,
    @Query("search") search?: string,
    @Query("offset") offset?: string,
  ) {
    const cabinetId = await this.cabinet(request);
    if (
      (search !== undefined &&
        (typeof search !== "string" || search.length > 140)) ||
      (offset !== undefined &&
        (typeof offset !== "string" || !/^\d{1,6}$/.test(offset)))
    ) {
      throw new BadRequestException("Проверьте параметры поиска");
    }
    const contains = search?.trim();
    const begin = Number(offset ?? "0");
    const matches = await this.db.bankTask.findMany({
      where: {
        cabinetId,
        ...(contains && {
          OR: ["subject", "externalId", "topic", "statement"].map((field) => ({
            [field]: { contains, mode: "insensitive" },
          })),
        }),
      },
      select: preview,
      orderBy: [{ updatedAt: "desc" }, { externalId: "asc" }],
      skip: begin,
      take: 51,
    });
    return {
      items: matches.slice(0, 50),
      next: matches.length > 50 ? begin + 50 : null,
    };
  }

  @Get("task")
  async detail(@Req() request: Request, @Query("id") externalId: string) {
    const cabinetId = await this.cabinet(request);
    if (
      typeof externalId !== "string" ||
      !externalId ||
      externalId.length > 120
    )
      throw new BadRequestException("Укажите ID задания");
    const task = await this.db.bankTask.findUnique({
      where: { cabinetId_externalId: { cabinetId, externalId } },
      select: { ...preview, body: true, packId: true },
    });
    if (!task) throw new NotFoundException("Задание не найдено");
    return task;
  }

  @Get("packs/:id/image")
  async image(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) packId: string,
    @Query("path") path: string,
  ) {
    const cabinetId = await this.cabinet(request);
    if (typeof path !== "string" || path.length > 260)
      throw new BadRequestException("Укажите путь изображения");
    const found = await this.db.bankAsset.findFirst({
      where: { cabinetId, packId, path },
      select: { mime: true, contents: true },
    });
    if (!found) throw new NotFoundException("Изображение не найдено");
    return new StreamableFile(found.contents, {
      type: found.mime,
      disposition: "inline",
    });
  }
}
