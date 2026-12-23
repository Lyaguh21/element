import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open, unlink } from "node:fs/promises";
import {
  HttpException,
  ConflictException,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { Entry } from "./archive-plan.js";
import { maxCourseBytes } from "./course-archive.js";
import { serveAsset } from "./bucket.js";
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
  Query,
  Req,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { field, sessionToken } from "../auth/session-http.js";
import { CoursesService } from "./courses.service.js";

function metadata(body: unknown) {
  return {
    title: field(body, "title", 1, 160),
    subject: field(body, "subject", 1, 80),
    direction: field(body, "direction", 1, 80),
  };
}

function positiveVersion(value: unknown) {
  const version =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (
    typeof version !== "number" ||
    !Number.isInteger(version) ||
    version < 1 ||
    version > 2_147_483_646
  ) {
    throw new BadRequestException("Укажите версию курса");
  }
  return version;
}

@Controller("learning/courses")
export class CoursesController {
  constructor(
    private readonly auth: AuthService,
    private readonly courses: CoursesService,
  ) {}

  private tutor(request: Request) {
    return this.auth.tutorCabinet(sessionToken(request));
  }

  @Get()
  async list(@Req() request: Request) {
    return this.courses.list(await this.tutor(request));
  }

  @Post()
  async create(@Req() request: Request, @Body() body: unknown) {
    return this.courses.create(await this.tutor(request), metadata(body));
  }

  @Get(":id")
  async get(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    return this.courses.get(await this.tutor(request), id);
  }

  @Put(":id")
  async update(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinet = await this.tutor(request);
    if (
      !body ||
      typeof body !== "object" ||
      !("version" in body) ||
      !("outline" in body)
    )
      throw new BadRequestException("Укажите версию и структуру курса");
    return this.courses.update(
      cabinet,
      id,
      positiveVersion(body.version),
      metadata(body),
      body.outline,
    );
  }

  @Post(":id/homework")
  async homework(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body("version") version: number,
    @Body("path") path: unknown,
    @Body("source") source: unknown,
    @Body("answerSource") answerSource?: unknown,
  ) {
    return this.courses.createHomework(
      await this.tutor(request),
      id,
      positiveVersion(version),
      path,
      source,
      answerSource,
    );
  }

  @Post(":id/archives/preview")
  @HttpCode(200)
  @Throttle({ default: { limit: 360, ttl: 60_000 } })
  async preview(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("upload") upload?: string,
    @Query("offset") offset?: string,
    @Query("size") size?: string,
  ) {
    const cabinet = await this.tutor(request);
    const encoding = request.headers["content-encoding"] ?? "identity";
    if (!request.is("application/zip") || encoding !== "identity")
      throw new BadRequestException("Выберите ZIP");
    const length = Number(request.headers["content-length"]);
    const expected = size === undefined ? undefined : Number(size);
    if (length > maxCourseBytes || (expected !== undefined && expected > maxCourseBytes))
      throw new PayloadTooLargeException("Выберите ZIP до 2 ГБ");
    const position = offset === undefined ? 0 : Number(offset);
    if (expected !== undefined && (!Number.isSafeInteger(expected) || expected < 1 ||
        !Number.isSafeInteger(position) || position < 0 ||
        !Number.isSafeInteger(length) || length < 1 || length > 8 * 1024 ** 2 ||
        position + length > expected || (!upload && position !== 0)))
      throw new BadRequestException("Некорректная часть ZIP");
    const token = upload || randomUUID();
    let pending = this.uploads.get(token);
    if (upload) {
      if (!pending || pending.cabinet !== cabinet || pending.id !== id)
        throw new NotFoundException("Загрузите архив заново");
      if (expected === undefined || pending.busy || pending.position !== position || pending.expected !== expected)
        throw new ConflictException("Части ZIP получены не по порядку");
    } else {
      await this.courses.get(cabinet, id);
      if (this.archiveFiles.size >= 3)
        throw new ServiceUnavailableException("Все слоты импорта заняты. Повторите позже.");
      const file = join(tmpdir(), "element-" + token + ".zip");
      this.archiveFiles.add(file);
      pending = { cabinet, id, file, expected, position: 0, busy: false };
      this.uploads.set(token, pending);
    }
    const { file } = pending;
    pending.busy = true;
    clearTimeout(pending.expiry);
    try {
      const handle = await open(file, upload ? "a" : "wx", 0o600);
      let total = 0;
      try {
        for await (const chunk of request.iterator({ destroyOnReturn: false })) {
          const bytes = chunk as Buffer;
          total += bytes.length;
          if (position + total > (expected ?? maxCourseBytes) ||
              (expected !== undefined && total > length)) {
            request.resume();
            throw new PayloadTooLargeException("Выберите ZIP до 2 ГБ");
          }
          let offset = 0;
          while (offset < bytes.length) {
            const { bytesWritten } = await handle.write(
              bytes,
              offset,
              bytes.length - offset,
            );
            offset += bytesWritten;
          }
        }
      } finally {
        await handle.close();
      }
      if (expected !== undefined && total !== length)
        throw new BadRequestException("Часть ZIP получена не полностью");
      if (expected !== undefined && position + total < expected) {
        pending.position = position + total;
        pending.busy = false;
        pending.expiry = setTimeout(() => {
          if (this.uploads.delete(token)) void this.releaseArchive(file);
        }, 10 * 60_000).unref();
        return { upload: token, offset: pending.position };
      }
      this.uploads.delete(token);
      const result = await this.courses.previewArchive(file);
      this.previews.set(token, { cabinet, id, file, entries: result.entries });
      setTimeout(() => {
        if (this.previews.delete(token)) void this.releaseArchive(file);
      }, 30 * 60_000).unref();
      return { ...result, token };
    } catch (error) {
      this.uploads.delete(token);
      await this.releaseArchive(file);
      throw error;
    }
  }
  private uploads = new Map<string, {
    cabinet: string;
    id: string;
    file: string;
    expected?: number;
    position: number;
    busy: boolean;
    expiry?: NodeJS.Timeout;
  }>();
  private archiveFiles = new Set<string>();
  private async releaseArchive(file: string) {
    try {
      await unlink(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") return;
    }
    this.archiveFiles.delete(file);
  }
  private previews = new Map<
    string,
    { cabinet: string; id: string; file: string; entries: Entry[] }
  >();
  private jobs = new Map<
    string,
    {
      token: string;
      done: number;
      total: number;
      finished: boolean;
      error?: string;
      warnings?: string[];
      createdTests?: number;
    }
  >();
  private previewFor(cabinet: string, id: string, token: string) {
    const data = this.previews.get(token);
    if (!data || data.cabinet !== cabinet || data.id !== id)
      throw new NotFoundException(
        "Загрузите архив заново. Предпросмотр действует 30 минут.",
      );
    return data;
  }
  @Post(":id/archives/discard")
  @HttpCode(204)
  async discard(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body("token") token: string,
  ) {
    const cabinet = await this.tutor(request);
    const data = this.previews.get(token);
    if (data?.cabinet === cabinet && data.id === id) {
      this.previews.delete(token);
      await this.releaseArchive(data.file);
    }
  }
  @Post(":id/archives/suggest")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async suggest(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body("token") token: string,
    @Body("content") content: boolean,
  ) {
    const cabinet = await this.tutor(request);
    const plan = this.previewFor(cabinet, id, token);
    return this.courses.suggest(
      cabinet,
      plan.entries,
      content === true ? plan.file : undefined,
    );
  }
  @Get(":id/archives/status")
  async status(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const cabinet = await this.tutor(request);
    return this.jobs.get(cabinet + ":" + id) ?? { finished: true };
  }
  @Post(":id/archives")
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async start(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body("token") token: string,
    @Body("version") version: number,
    @Body("entries") entries: unknown,
  ) {
    const cabinet = await this.tutor(request);
    const key = cabinet + ":" + id;
    const { file } = this.previewFor(cabinet, id, token);
    if (this.jobs.get(key)?.finished === false)
      throw new ConflictException("Импорт уже запущен");
    positiveVersion(version);
    if (!Array.isArray(entries))
      throw new BadRequestException("Проверьте структуру");
    this.previews.delete(token);
    const job = { token, done: 0, total: entries.length + 1, finished: false };
    this.jobs.set(key, job);
    void this.courses
      .importArchive(
        cabinet,
        id,
        version,
        file,
        entries,
        (done, total) => Object.assign(job, { done, total }),
      )
      .then(({ warnings, createdTests }) => {
        Object.assign(job, { warnings, createdTests, done: job.total });
      })
      .catch((error) => {
        Object.assign(job, {
          error:
            error instanceof HttpException
              ? error.message
              : "Не удалось загрузить курс",
        });
      })
      .finally(() => {
        job.finished = true;
        void this.releaseArchive(file);
        setTimeout(() => {
          if (this.jobs.get(key) === job) this.jobs.delete(key);
        }, 3600000).unref();
      });
    return { token };
  }

  @Post(":id/assets")
  @Throttle({ default: { limit: 500, ttl: 60_000 } })
  async upload(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("name") name: string,
    @Body() data: unknown,
  ) {
    return this.courses.upload(await this.tutor(request), id, name, data);
  }

  @Get(":id/assets")
  async asset(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("path") path: string,
    @Query("view") view?: string,
  ) {
    if (typeof path !== "string" || !path.length || path.length > 500)
      throw new BadRequestException("Укажите путь файла");
    const asset = await this.courses.download(
      await this.tutor(request),
      id,
      path,
    );
    return serveAsset(asset, path, view);
  }
}
