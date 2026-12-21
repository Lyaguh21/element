import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { sessionToken } from "../auth/session-http.js";
import { TelegramService } from "./telegram.service.js";

export const telegramWebhookPath = "/telegram/webhook";

@Controller("telegram")
export class TelegramController {
  constructor(
    private readonly auth: AuthService,
    private readonly telegram: TelegramService,
  ) {}

  @Get()
  async status(@Req() request: Request) {
    return this.telegram.status(
      await this.auth.authenticate(sessionToken(request)),
    );
  }

  @Patch("preferences")
  async preferences(@Req() request: Request, @Body() body: unknown) {
    const account = await this.auth.authenticate(sessionToken(request));
    if (
      !body ||
      typeof body !== "object" ||
      !("category" in body) ||
      !("enabled" in body) ||
      (body.category !== "notifyWork" &&
        body.category !== "notifyLessons" &&
        body.category !== "notifyPayments" &&
        body.category !== "notifyBugReports") ||
      typeof body.enabled !== "boolean"
    )
      throw new BadRequestException(
        "Укажите категорию и состояние уведомлений",
      );
    await this.telegram.setPreference(account, body.category, body.enabled);
    return { enabled: body.enabled };
  }

  @Post("link")
  async link(@Req() request: Request) {
    return this.telegram.create(
      await this.auth.authenticate(sessionToken(request)),
    );
  }

  @Post("confirm")
  @HttpCode(204)
  async confirm(@Req() request: Request) {
    await this.telegram.confirm(
      await this.auth.authenticate(sessionToken(request)),
    );
  }

  @Delete("link")
  @HttpCode(204)
  async disconnect(@Req() request: Request) {
    await this.telegram.disconnect(
      await this.auth.authenticate(sessionToken(request)),
    );
  }

  @Post("webhook")
  @HttpCode(204)
  async receive(
    @Headers("x-telegram-bot-api-secret-token") secret: string | undefined,
    @Body() update: unknown,
  ) {
    await this.telegram.update(secret, update);
  }
}
