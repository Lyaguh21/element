import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Post, Put, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService, publicAccount } from './auth.service.js';

const secure = process.env.NODE_ENV === 'production';
const cookieName = secure ? '__Host-element-session' : 'element-session';
const cookieOptions = { httpOnly: true, sameSite: 'strict' as const, secure, path: '/' };

function sessionToken(request: Request) {
  const prefix = `${cookieName}=`;
  const values = (request.headers.cookie ?? '').split(';').map((part) => part.trim()).filter((part) => part.startsWith(prefix));
  const token = values.length === 1 ? values[0].slice(prefix.length) : undefined;
  return token && /^[a-zA-Z0-9_-]{43}$/.test(token) ? token : undefined;
}

function field(body: unknown, name: string, min: number, max: number, trim = true) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Ожидается объект JSON');
  const value = (body as Record<string, unknown>)[name];
  if (typeof value !== 'string') throw new BadRequestException(`Некорректное поле: ${name}`);
  const normalized = trim ? value.trim() : value;
  if (normalized.length < min || normalized.length > max) throw new BadRequestException(`Некорректная длина поля: ${name}`);
  return normalized;
}

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('session')
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async login(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const { account, token, expiresAt } = await this.auth.login(field(body, 'login', 3, 64), field(body, 'password', 1, 128, false));
    await this.auth.logout(sessionToken(request));
    response.cookie(cookieName, token, { ...cookieOptions, expires: expiresAt });
    return account;
  }

  @Get('session')
  async session(@Req() request: Request) {
    return publicAccount(await this.auth.authenticate(sessionToken(request)));
  }

  @Delete('session')
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(sessionToken(request));
    response.clearCookie(cookieName, cookieOptions);
  }

  @Put('account/password')
  @HttpCode(204)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async changePassword(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const account = await this.auth.authenticate(sessionToken(request));
    await this.auth.changePassword(account, field(body, 'password', 1, 128, false), field(body, 'newPassword', 12, 128, false));
    response.clearCookie(cookieName, cookieOptions);
  }

  @Post('admin/tutors')
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  async createTutor(@Body() body: unknown, @Req() request: Request) {
    const account = await this.auth.authenticate(sessionToken(request));
    return this.auth.createTutor(account, {
      login: field(body, 'login', 3, 64),
      name: field(body, 'name', 2, 120),
    });
  }
}
