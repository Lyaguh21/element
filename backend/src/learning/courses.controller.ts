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
  ) {
    return this.courses.createHomework(
      await this.tutor(request),
      id,
      positiveVersion(version),
      path,
    );
  }

  @Post(":id/archives/preview")
  @HttpCode(200)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  async preview(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() archive: unknown,
  ) {
    return this.courses.previewArchive(await this.tutor(request), id, archive);
  }

  @Post(":id/archives")
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async importArchive(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("version") version: string,
    @Body() archive: unknown,
  ) {
    return this.courses.importArchive(
      await this.tutor(request),
      id,
      positiveVersion(version),
      archive,
    );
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
