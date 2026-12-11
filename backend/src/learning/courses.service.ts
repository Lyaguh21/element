import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Database } from '../database.js';
import type { Prisma } from '../generated/prisma/client.js';
import { readCourseArchive, CourseArchiveError } from './course-archive.js';
import { validateCourseBundle } from './import-contracts.js';
import type { CourseBundle } from './import-contracts.js';

const fields = { id: true, title: true, subject: true, direction: true, version: true, outline: true, updatedAt: true } as const;

type Outline = Pick<CourseBundle, 'sections' | 'unclassified'>;
type Metadata = Pick<CourseBundle, 'title' | 'subject'> & { direction: string };

const emptyOutline = { sections: [], unclassified: [] };

@Injectable()
export class CoursesService {
  constructor(private readonly db: Database) {}

  async list(cabinetId: string) {
    const courses = await this.db.course.findMany({
      where: { cabinetId }, select: { ...fields, enrollments: { select: { studentId: true } } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    });
    return courses.map(({ enrollments, ...course }) => ({ ...course, studentIds: enrollments.map(({ studentId }) => studentId) }));
  }

  async get(cabinetId: string, id: string) {
    const course = await this.db.course.findFirst({ where: { cabinetId, id }, select: {
      ...fields, publishedOutline: true, enrollments: { select: { studentId: true } },
    } });
    if (!course) throw new NotFoundException('Курс не найден');
    const { publishedOutline, enrollments, ...details } = course;
    return { ...details, published: publishedOutline !== null, studentIds: enrollments.map(({ studentId }) => studentId) };
  }

  create(cabinetId: string, metadata: Metadata) {
    return this.db.course.create({ data: { cabinetId, ...metadata, outline: emptyOutline }, select: fields });
  }

  async update(cabinetId: string, id: string, version: number, metadata: Metadata, outline: unknown) {
    await this.get(cabinetId, id);
    if (!outline || typeof outline !== 'object' || !('sections' in outline) || !('unclassified' in outline)) {
      throw new BadRequestException('Ожидается структура курса');
    }
    const { sections, unclassified } = outline;
    const assets = await this.db.courseAsset.findMany({ where: { courseId: id, course: { cabinetId } }, select: { path: true } });
    const validated = validateCourseBundle({
      schemaVersion: 1, ...metadata, sections, unclassified,
    }, new Set(assets.map(({ path }) => path)), { allowEmpty: true });
    if (!validated.value) throw new UnprocessableEntityException({ message: 'Проверьте структуру курса', issues: validated.issues });
    const updated = await this.db.course.updateManyAndReturn({
      where: { cabinetId, id, version },
      data: { ...metadata, outline: this.jsonOutline(validated.value), version: { increment: 1 } },
      select: fields,
    });
    if (!updated.length) this.staleVersion();
    return updated[0];
  }

  async previewArchive(cabinetId: string, id: string, data: unknown) {
    await this.get(cabinetId, id);
    const { manifest, files } = await this.readArchive(data);
    return { outline: { sections: manifest.sections, unclassified: manifest.unclassified }, fileCount: files.size };
  }

  async importArchive(cabinetId: string, id: string, version: number, data: unknown) {
    const course = await this.get(cabinetId, id);
    if (course.version !== version) this.staleVersion();
    const { manifest, files } = await this.readArchive(data);
    const outline = course.outline as Outline;
    const merged = { sections: [...outline.sections, ...manifest.sections], unclassified: [...outline.unclassified, ...manifest.unclassified] };
    return this.db.$transaction(async (tx) => {
      const updated = await tx.course.updateManyAndReturn({
        where: { cabinetId, id, version },
        data: { outline: this.jsonOutline(merged), version: { increment: 1 } },
        select: fields,
      });
      if (!updated.length) this.staleVersion();
      const existing = await tx.courseAsset.findFirst({ where: { courseId: id, path: { in: [...files.keys()] } }, select: { path: true } });
      if (existing) throw new ConflictException(`Файл уже есть в курсе: ${existing.path}`);
      const persisted = await tx.courseAsset.findMany({ where: { courseId: id }, select: { path: true } });
      const paths = new Set([...persisted.map(({ path }) => path), ...files.keys()]);
      const validated = validateCourseBundle({ schemaVersion: 1, title: course.title, subject: course.subject, ...merged }, paths, { allowEmpty: true });
      if (!validated.value) throw new UnprocessableEntityException({ message: 'Структура курса превышает допустимые размеры', issues: validated.issues });
      await tx.courseAsset.createMany({
        data: [...files].map(([path, contents]) => ({ courseId: id, path, contents: new Uint8Array(contents) })),
      });
      return updated[0];
    });
  }

  async download(cabinetId: string, id: string, path: string) {
    const asset = await this.db.courseAsset.findFirst({ where: { courseId: id, path, course: { cabinetId } }, select: { contents: true } });
    if (!asset) throw new NotFoundException('Файл курса не найден');
    return asset.contents;
  }

  private jsonOutline(outline: Outline): Prisma.InputJsonValue {
    return { sections: outline.sections, unclassified: outline.unclassified };
  }

  private staleVersion(): never {
    throw new ConflictException('Курс изменился. Откройте актуальную версию и повторите действие.');
  }

  private async readArchive(data: unknown) {
    if (!Buffer.isBuffer(data)) throw new BadRequestException('Загрузите ZIP с Content-Type: application/zip');
    try { return await readCourseArchive(data); }
    catch (error) {
      if (error instanceof CourseArchiveError) throw new UnprocessableEntityException({ message: error.message, issues: error.issues });
      throw error;
    }
  }
}
