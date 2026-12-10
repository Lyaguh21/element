import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req, StreamableFile } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { field, sessionToken } from '../auth/session-http.js';
import { CoursesService } from './courses.service.js';

function metadata(body: unknown) {
  return { title: field(body, 'title', 1, 160), subject: field(body, 'subject', 1, 80), direction: field(body, 'direction', 1, 80) };
}

function positiveVersion(value: unknown) {
  const version = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > 2_147_483_646) {
    throw new BadRequestException('Укажите версию курса');
  }
  return version;
}

@Controller('learning/courses')
export class CoursesController {
  constructor(private readonly auth: AuthService, private readonly courses: CoursesService) {}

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

  @Get(':id')
  async get(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.courses.get(await this.tutor(request), id);
  }

  @Put(':id')
  async update(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const cabinet = await this.tutor(request);
    if (!body || typeof body !== 'object' || !('version' in body) || !('outline' in body)) throw new BadRequestException('Укажите версию и структуру курса');
    return this.courses.update(cabinet, id, positiveVersion(body.version), metadata(body), body.outline);
  }

  @Post(':id/archives/preview')
  @HttpCode(200)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  async preview(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Body() archive: unknown) {
    return this.courses.previewArchive(await this.tutor(request), id, archive);
  }

  @Post(':id/archives')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async importArchive(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Query('version') version: string, @Body() archive: unknown) {
    return this.courses.importArchive(await this.tutor(request), id, positiveVersion(version), archive);
  }

  @Get(':id/assets')
  async asset(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Query('path') path: string) {
    if (typeof path !== 'string' || !path.length || path.length > 500) throw new BadRequestException('Укажите путь файла');
    const contents = await this.courses.download(await this.tutor(request), id, path);
    const name = path.split('/').at(-1) ?? 'file';
    const encoded = encodeURIComponent(name).replace(/['()*]/g, (part) => '%' + part.charCodeAt(0).toString(16));
    return new StreamableFile(contents, { type: 'application/octet-stream', disposition: `attachment; filename*=UTF-8''${encoded}` });
  }
}
