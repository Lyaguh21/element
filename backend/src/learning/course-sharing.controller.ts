import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe, Put, Query, Req, StreamableFile } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service.js';
import { sessionToken } from '../auth/session-http.js';
import { Database } from '../database.js';
import { Prisma } from '../generated/prisma/client.js';
import type { CourseBundle, CourseNode } from './import-contracts.js';

function versioned(body: unknown) {
  if (!body || typeof body !== 'object' || !('version' in body) || typeof body.version !== 'number'
    || !Number.isInteger(body.version) || body.version < 1 || body.version >= 2_147_483_647) {
    throw new BadRequestException('Укажите версию курса');
  }
  return body as Record<string, unknown> & { version: number };
}

function availableFiles(nodes: CourseNode[]): string[] {
  return nodes.flatMap((node) => node.type === 'folder' ? availableFiles(node.children)
    : node.materials.flatMap((material) => material.type === 'file' ? [material.path] : material.sourcePath ? [material.sourcePath] : []));
}

@Controller('learning')
export class CourseSharingController {
  constructor(private readonly auth: AuthService, private readonly db: Database) {}

  @Put('courses/:id/enrollment')
  async enroll(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const { version, studentIds } = versioned(body);
    if (!Array.isArray(studentIds) || studentIds.length > 150 || studentIds.some((student) =>
      typeof student !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(student))) {
      throw new BadRequestException('Некорректный список участников курса');
    }
    const ids = [...new Set<string>(studentIds)];
    const nextVersion = await this.db.$transaction(async (tx) => {
      const current = await tx.course.findFirst({ where: { cabinetId, id }, select: { id: true } });
      if (!current) throw new NotFoundException('Курс не найден');
      const changed = await tx.course.updateMany({ where: { cabinetId, id, version }, data: { version: { increment: 1 } } });
      if (!changed.count) throw new ConflictException('Курс был изменён. Обновите страницу.');
      const valid = await tx.studentProfile.count({ where: {
        cabinetId, id: { in: ids }, OR: [{ archived: false }, { enrollments: { some: { courseId: id } } }],
      } });
      if (valid !== ids.length) throw new BadRequestException('Участники должны быть активными учениками вашего кабинета');
      await tx.courseEnrollment.deleteMany({ where: { courseId: id, cabinetId, studentId: { notIn: ids } } });
      if (ids.length) await tx.courseEnrollment.createMany({ data: ids.map((studentId) => ({ courseId: id, cabinetId, studentId })), skipDuplicates: true });
      return version + 1;
    });
    return { version: nextVersion, studentIds: ids };
  }

  @Put('courses/:id/publication')
  async publish(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const cabinetId = await this.auth.tutorCabinet(sessionToken(request));
    const { version, published } = versioned(body);
    if (typeof published !== 'boolean') throw new BadRequestException('Укажите состояние публикации');
    const course = await this.db.course.findFirst({ where: { cabinetId, id }, select: { outline: true } });
    if (!course) throw new NotFoundException('Курс не найден');
    const { sections } = course.outline as Pick<CourseBundle, 'sections'>;
    if (published && !sections.some(({ children }) => children.length)) throw new BadRequestException('Перед публикацией добавьте содержание курса');
    const changed = await this.db.course.updateMany({
      where: { cabinetId, id, version },
      data: { publishedOutline: published ? { sections } : Prisma.DbNull, version: { increment: 1 } },
    });
    if (!changed.count) throw new ConflictException('Курс был изменён. Обновите страницу.');
    return { version: version + 1, published };
  }

  private async student(request: Request) {
    const account = await this.auth.authenticate(sessionToken(request));
    if (account.role !== 'STUDENT' || account.mustChangePassword || !account.cabinetId) throw new ForbiddenException();
    return {
      cabinetId: account.cabinetId,
      publishedOutline: { not: Prisma.DbNull },
      enrollments: { some: { studentId: account.id, student: { archived: false } } },
    } satisfies Prisma.CourseWhereInput;
  }

  @Get('student/courses')
  async list(@Req() request: Request) {
    return this.db.course.findMany({
      where: await this.student(request), select: { id: true, title: true, subject: true, direction: true }, orderBy: { title: 'asc' },
    });
  }

  @Get('student/courses/:id')
  async detail(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string) {
    const course = await this.db.course.findFirst({
      where: { ...await this.student(request), id },
      select: { id: true, title: true, subject: true, direction: true, publishedOutline: true },
    });
    if (!course?.publishedOutline) throw new NotFoundException('Курс не найден');
    const { publishedOutline, ...metadata } = course;
    return { ...metadata, outline: publishedOutline };
  }

  @Get('student/courses/:id/assets')
  async download(@Req() request: Request, @Param('id', ParseUUIDPipe) id: string, @Query('path') path: string) {
    if (typeof path !== 'string' || !path || path.length > 500) throw new BadRequestException('Укажите путь файла');
    const where = await this.student(request);
    const course = await this.db.course.findFirst({ where: { ...where, id }, select: { publishedOutline: true } });
    const outline = course?.publishedOutline as Pick<CourseBundle, 'sections'> | undefined;
    if (!outline?.sections.some(({ children }) => availableFiles(children).includes(path))) throw new NotFoundException('Файл курса не найден');
    const asset = await this.db.courseAsset.findFirst({ where: { courseId: id, path, course: where }, select: { contents: true } });
    if (!asset) throw new NotFoundException('Файл курса не найден');
    const name = path.split('/').at(-1) ?? 'file';
    const encoded = encodeURIComponent(name).replace(/['()*]/g, (part) => '%' + part.charCodeAt(0).toString(16));
    return new StreamableFile(asset.contents, { type: 'application/octet-stream', disposition: `attachment; filename*=UTF-8''${encoded}` });
  }
}
