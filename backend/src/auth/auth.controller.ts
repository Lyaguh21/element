import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Res,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { AuthService, publicAccount } from "./auth.service.js";

import {
  cookieName,
  cookieOptions,
  field,
  sessionToken,
} from "./session-http.js";

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("session")
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async login(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { account, token, expiresAt } = await this.auth.login(
      field(body, "login", 3, 64),
      field(body, "password", 1, 128, false),
    );
    await this.auth.logout(sessionToken(request));
    response.cookie(cookieName, token, {
      ...cookieOptions,
      expires: expiresAt,
    });
    return account;
  }

  @Get("session")
  async session(@Req() request: Request) {
    return publicAccount(await this.auth.authenticate(sessionToken(request)));
  }

  @Delete("session")
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(sessionToken(request));
    response.clearCookie(cookieName, cookieOptions);
  }

  @Put("account/password")
  @HttpCode(204)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async changePassword(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    await this.auth.changePassword(
      account,
      field(body, "password", 1, 128, false),
      field(body, "newPassword", 12, 128, false),
    );
    response.clearCookie(cookieName, cookieOptions);
  }

  @Post("admin/tutors")
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  async createTutor(@Body() body: unknown, @Req() request: Request) {
    const account = await this.auth.authenticate(sessionToken(request));
    const plan =
      body && typeof body === "object" && "plan" in body ? body.plan : "BASIC";
    if (plan !== "BASIC" && plan !== "PRO")
      throw new BadRequestException("Недопустимый тариф");
    return this.auth.createTutor(account, {
      plan,
      login: field(body, "login", 3, 64),
      name: field(body, "name", 2, 120),
    });
  }

  @Put("admin/tutors/:id/plan")
  async setTutorPlan(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() request: Request,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    const plan = field(body, "plan", 1, 10);
    if (plan !== "BASIC" && plan !== "PRO")
      throw new BadRequestException("Недопустимый тариф");
    return this.auth.setTutorPlan(account, id, plan);
  }

  @Get("account/plan")
  async plan(@Req() request: Request) {
    const account = await this.auth.authenticate(sessionToken(request));
    return this.auth.plan(account);
  }

  @Put("account/time-zone")
  async changeTimeZone(@Req() request: Request, @Body() body: unknown) {
    const account = await this.auth.authenticate(sessionToken(request));
    const value =
      body && typeof body === "object" && "utcOffsetMinutes" in body
        ? body.utcOffsetMinutes
        : undefined;
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < -720 ||
      value > 840 ||
      value % 15 !== 0
    ) {
      throw new BadRequestException("Укажите смещение от UTC с шагом 15 минут");
    }
    return this.auth.changeTimeZone(account, value);
  }

  @Put("account/name")
  async changeName(@Req() request: Request, @Body() body: unknown) {
    const account = await this.auth.authenticate(sessionToken(request));
    return this.auth.changeName(account, field(body, "name", 2, 120));
  }
}
