import {
  BadRequestException,
  Body,
  Controller,
  Get,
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
import { AdminService } from "./admin.service.js";

@Controller()
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly auth: AuthService,
  ) {}

  @Get("admin/tutors")
  async tutors(@Req() request: Request) {
    return this.admin.tutors(
      await this.auth.authenticate(sessionToken(request)),
    );
  }

  @Put("admin/tutors/:id/ai-limit")
  async limit(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body("limit") limit: unknown,
  ) {
    const admin = await this.auth.authenticate(sessionToken(request));
    if (
      limit !== null &&
      (typeof limit !== "number" ||
        !Number.isInteger(limit) ||
        limit < 0 ||
        limit > 2147483647)
    ) {
      throw new BadRequestException(
        "Укажите целое неотрицательное число токенов",
      );
    }
    return this.admin.setLimit(admin, id, limit);
  }

  @Put("admin/tutors/:id/access")
  async updateAccess(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    if (
      !body ||
      typeof body !== "object" ||
      !("enabled" in body) ||
      typeof body.enabled !== "boolean"
    ) {
      throw new BadRequestException("Укажите состояние доступа");
    }
    return this.admin.setTutorEnabled(account, id, body.enabled);
  }

  @Get("admin/bug-reports")
  async bugs(@Req() request: Request) {
    return this.admin.bugReports(
      await this.auth.authenticate(sessionToken(request)),
    );
  }

  @Put("admin/bug-reports/:id")
  async reviewBug(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    const status = field(body, "status", 1, 20);
    if (status !== "OPEN" && status !== "IN_PROGRESS" && status !== "RESOLVED")
      throw new BadRequestException("Неизвестный статус");
    return this.admin.reviewBug(
      account,
      id,
      status,
      field(body, "note", 0, 2000),
    );
  }

  @Post("privacy-requests")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async privacyRequest(@Req() request: Request, @Body() body: unknown) {
    const account = await this.auth.authenticate(sessionToken(request));
    return this.admin.reportBug(
      account,
      "Запрос о данных · " + field(body, "title", 3, 120),
      field(body, "description", 10, 4000),
    );
  }

  @Post("bug-reports")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async reportBug(@Req() request: Request, @Body() body: unknown) {
    const account = await this.auth.authenticate(sessionToken(request));
    return this.admin.reportBug(
      account,
      field(body, "title", 3, 140),
      field(body, "description", 10, 4000),
    );
  }
}
