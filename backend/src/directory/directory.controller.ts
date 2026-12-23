import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { field, sessionToken } from "../auth/session-http.js";
import { groupInput, studentInput } from "./directory-input.js";
import { DirectoryService } from "./directory.service.js";

@Controller("directory")
export class DirectoryController {
  constructor(
    private readonly auth: AuthService,
    private readonly directory: DirectoryService,
  ) {}

  private cabinet(request: Request) {
    return this.auth.tutorCabinet(sessionToken(request));
  }

  @Get()
  async list(@Req() request: Request) {
    return this.directory.list(await this.cabinet(request));
  }

  @Post("students")
  @Throttle({ default: { limit: 16, ttl: 60_000 } })
  async createStudent(@Req() request: Request, @Body() body: unknown) {
    return this.directory.createStudent(
      await this.cabinet(request),
      studentInput(body),
    );
  }

  @Put("students/:id")
  @Throttle({ default: { limit: 16, ttl: 60_000 } })
  async updateStudent(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.directory.updateStudent(
      await this.cabinet(request),
      id,
      studentInput(body),
    );
  }

  @Put("students/:id/archive")
  async archive(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    if (
      !body ||
      typeof body !== "object" ||
      !("archived" in body) ||
      typeof body.archived !== "boolean"
    ) {
      throw new BadRequestException("Укажите состояние архива");
    }
    return this.directory.archive(
      await this.cabinet(request),
      id,
      body.archived,
    );
  }

  @Get("students/:id/credentials")
  @Header("Cache-Control", "no-store")
  @Throttle({ default: { limit: 16, ttl: 60_000 } })
  async access(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    return this.directory.getAccess(await this.cabinet(request), id);
  }

  @Post("students/:id/credentials")
  @Header("Cache-Control", "no-store")
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async reset(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinet = await this.cabinet(request);
    const role = field(body, "role", 1, 10);
    if (role !== "STUDENT" && role !== "PARENT")
      throw new BadRequestException("Укажите ученика или родителя");
    return this.directory.resetAccess(cabinet, id, role);
  }

  @Delete("students/:id")
  async deleteStudent(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    await this.directory.archive(
      await this.cabinet(request),
      id,
      true,
      new Date(),
    );
    return { deleted: true };
  }

  @Post("groups")
  async createGroup(@Req() request: Request, @Body() body: unknown) {
    return this.directory.saveGroup(
      await this.cabinet(request),
      groupInput(body),
    );
  }

  @Put("groups/:id")
  async updateGroup(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    return this.directory.saveGroup(
      await this.cabinet(request),
      groupInput(body),
      id,
    );
  }
}
