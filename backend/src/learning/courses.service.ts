import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { storeFile, putObject, readObject, renderDocument } from "./bucket.js";
import { randomUUID } from "node:crypto";
import { Database } from "../database.js";
import type { Prisma } from "../generated/prisma/client.js";
import { CourseArchiveError } from "./course-archive.js";
import { HttpException } from "@nestjs/common";
import { OpenRouter } from "./openrouter.js";
import { documentTest } from "./document-test.js";
import type { DraftQuestion } from "./import-contracts.js";
import {
  workIds,
  validateCourseBundle,
  validateTestDraft,
} from "./import-contracts.js";
import type { CourseBundle } from "./import-contracts.js";

const fields = {
  id: true,
  title: true,
  subject: true,
  direction: true,
  version: true,
  outline: true,
  updatedAt: true,
} as const;

type Outline = Pick<CourseBundle, "sections" | "unclassified">;
type Metadata = Pick<CourseBundle, "title" | "subject"> & { direction: string };

const emptyOutline = { sections: [], unclassified: [] };

import {
  planArchive,
  classify,
  isPresentation,
  answerFor,
  lessons,
  checkStructure,
  type Entry,
} from "./archive-plan.js";
import { metered } from "./ai-limit.js";
import { ForbiddenException } from "@nestjs/common";
@Injectable()
export class CoursesService {
  constructor(
    private readonly db: Database,
    private readonly openRouter: OpenRouter,
  ) {}

  async list(cabinetId: string) {
    const courses = await this.db.course.findMany({
      where: { cabinetId },
      select: { ...fields, enrollments: { select: { studentId: true } } },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });
    return courses.map(({ enrollments, ...course }) => ({
      ...course,
      studentIds: enrollments.map(({ studentId }) => studentId),
    }));
  }

  async get(cabinetId: string, id: string) {
    const course = await this.db.course.findFirst({
      where: { cabinetId, id },
      select: {
        ...fields,
        enrollments: { select: { studentId: true } },
      },
    });
    if (!course) throw new NotFoundException("Курс не найден");
    const { enrollments, ...details } = course;
    return {
      ...details,
      studentIds: enrollments.map(({ studentId }) => studentId),
    };
  }

  async create(cabinetId: string, metadata: Metadata) {
    const id = randomUUID();
    await putObject(
      "courses/" + id + "/course.json",
      Buffer.from(JSON.stringify({ ...metadata, ...emptyOutline })),
    );
    return this.db.course.create({
      data: { id, cabinetId, ...metadata, outline: emptyOutline },
      select: fields,
    });
  }

  async createHomework(
    cabinetId: string,
    id: string,
    version: number,
    path: unknown,
    source?: unknown,
    answerSource?: unknown,
  ) {
    if (
      !Array.isArray(path) ||
      path.length < 2 ||
      path.length > 6 ||
      !path.every((index) => Number.isInteger(index) && index >= 0)
    ) {
      throw new BadRequestException("Выберите урок");
    }
    const course = await this.get(cabinetId, id);
    if (course.version !== version) this.staleVersion();
    const outline = course.outline as Outline;
    let nodes = outline.sections[path[0]]?.children ?? [];
    for (const index of path.slice(1, -1)) {
      const node = nodes[index];
      if (node?.type !== "folder")
        throw new NotFoundException("Подраздел не найден");
      nodes = node.children;
    }
    const lesson = nodes[path.at(-1)];
    if (lesson?.type !== "lesson")
      throw new NotFoundException("Урок не найден");

    const homeworkId = randomUUID();
    let questions: DraftQuestion[] = [];
    let title = ("ДЗ · " + lesson.title).slice(0, 160);
    if (source !== undefined) {
      const material = lesson.materials.find(
        (m) => m.type === "file" && m.path === source,
      );
      if (
        !material ||
        material.type !== "file" ||
        !/\.(docx?|pdf)$/i.test(material.path)
      )
        throw new BadRequestException("Выберите Word или PDF из урока");
      if (classify(material.path) === "Ответы")
        throw new BadRequestException(
          "Выберите файл с заданиями. Ключ будет подключён автоматически.",
        );
      const asset = await this.download(cabinetId, id, material.path);
      const buffer = asset.objectKey
        ? await readObject(asset.objectKey)
        : Buffer.from(asset.contents!);
      const paths = lesson.materials
        .map((m) => (m.type === "file" ? m.path : m.sourcePath))
        .filter((p): p is string => !!p);
      const works = paths.filter(
        (p) =>
          p === material.path || !["Ответы", "Материал"].includes(classify(p)),
      );
      if (
        answerSource !== undefined &&
        (typeof answerSource !== "string" ||
          answerSource === source ||
          !paths.includes(answerSource))
      )
        throw new BadRequestException("Выберите файл ответов в этом уроке");
      const key =
        answerSource ??
        answerFor(
          material.path,
          paths.filter((p) => classify(p) === "Ответы" && p !== material.path),
          works,
        );
      for (const file of lesson.materials) {
        if ((file.type === "file" ? file.path : file.sourcePath) === key && key)
          file.hidden = true;
      }
      const answer = key ? await this.download(cabinetId, id, key) : undefined;
      questions = (
        await documentTest(
          this.db,
          this.openRouter,
          cabinetId,
          buffer,
          material.path.split(".").at(-1)!.toLowerCase(),
          answer && key
            ? {
                path: key,
                body: answer.objectKey
                  ? await readObject(answer.objectKey)
                  : Buffer.from(answer.contents!),
              }
            : undefined,
        )
      ).questions;
      title = material.title.replace(/\.[^.]+$/, "").slice(0, 160) || title;
      material.hidden = true;
      await putObject(
        "courses/" +
          id +
          "/drafts/" +
          homeworkId +
          "/" +
          randomUUID() +
          ".json",
        Buffer.from(JSON.stringify({ title, questions, durationMinutes: 0 })),
      );
    }
    lesson.homeworkIds = [...workIds(lesson), homeworkId];
    delete lesson.homeworkId;
    await putObject(
      "courses/" + id + "/versions/" + randomUUID() + ".json",
      Buffer.from(JSON.stringify({ ...course, outline })),
    );
    return this.db.$transaction(async (tx) => {
      const [updated] = await tx.course.updateManyAndReturn({
        where: { id, cabinetId, version },
        data: { outline: this.jsonOutline(outline), version: { increment: 1 } },
        select: fields,
      });
      if (!updated) this.staleVersion();
      await tx.courseTest.create({
        data: {
          id: homeworkId,
          courseId: id,
          isHomework: true,
          questions,
          durationMinutes: 0,
          title,
        },
      });
      return { updated, homeworkId };
    });
  }

  async update(
    cabinetId: string,
    id: string,
    version: number,
    metadata: Metadata,
    outline: unknown,
  ) {
    const previous = await this.get(cabinetId, id);
    if (
      !outline ||
      typeof outline !== "object" ||
      !("sections" in outline) ||
      !("unclassified" in outline)
    ) {
      throw new BadRequestException("Ожидается структура курса");
    }
    const { sections, unclassified } = outline;
    const assets = await this.db.courseAsset.findMany({
      where: { courseId: id, course: { cabinetId } },
      select: { path: true },
    });
    const validated = validateCourseBundle(
      {
        schemaVersion: 1,
        ...metadata,
        sections,
        unclassified,
      },
      new Set(assets.map(({ path }) => path)),
      { allowEmpty: true },
    );
    if (!validated.value)
      throw new UnprocessableEntityException({
        message: "Проверьте структуру курса",
        issues: validated.issues,
      });
    checkStructure(validated.value.sections);
    const homeworkIds = new Set<string>();
    const oldText = new Map<string, number>();
    const existingFiles = new Set<string>();
    function visit(
      nodes: CourseBundle["sections"][number]["children"],
      original: boolean,
    ) {
      for (const node of nodes) {
        if (node.type === "folder") {
          visit(node.children, original);
          continue;
        }
        for (const testId of workIds(node)) {
          if (original) homeworkIds.add(testId);
          else if (!homeworkIds.delete(testId))
            throw new BadRequestException("Создайте отдельное ДЗ для урока");
        }
        if (!original && !node.lessonId) node.lessonId = randomUUID();
        for (const material of node.materials) {
          if (material.type === "file") {
            if (original) existingFiles.add(material.path);
            else if (
              !existingFiles.has(material.path) &&
              classify(material.path) === "Ответы"
            )
              material.hidden = true;
            continue;
          }
          const key = JSON.stringify([
            material.title,
            material.markdown,
            material.sourcePath,
          ]);
          const count = oldText.get(key) ?? 0;
          if (!original && !count)
            throw new BadRequestException("Загрузите материал файлом");
          oldText.set(key, count + (original ? 1 : -1));
        }
      }
    }
    for (const section of (previous.outline as Outline).sections)
      visit(section.children, true);
    for (const section of validated.value.sections)
      visit(section.children, false);
    await putObject(
      "courses/" + id + "/versions/" + randomUUID() + ".json",
      Buffer.from(JSON.stringify(validated.value)),
    );
    const updated = await this.db.course.updateManyAndReturn({
      where: { cabinetId, id, version },
      data: {
        ...metadata,
        outline: this.jsonOutline(validated.value),
        version: { increment: 1 },
      },
      select: fields,
    });
    if (!updated.length) this.staleVersion();
    return updated[0];
  }

  async previewArchive(cabinetId: string, id: string, data: unknown) {
    await this.get(cabinetId, id);
    const { entries, assignments } = await this.readArchive(data);
    return {
      entries,
      homeworkCount: assignments.length,
      documents: assignments.filter((a) => a.ext !== "json").map((a) => a.path),
    };
  }
  async suggest(cabinetId: string, entries: Entry[], archive?: Buffer) {
    const cabinet = await this.db.cabinet.findUniqueOrThrow({
      where: { id: cabinetId },
    });
    if (cabinet.plan !== "PRO")
      throw new ForbiddenException("Для анализа нужен Pro");
    const result: Entry[] = [];
    const files = archive ? (await this.readArchive(archive)).files : undefined;
    const size = files ? 6 : 35;
    for (let i = 0; i < entries.length; i += size) {
      const batch = entries.slice(i, i + size);
      const samples: { index: number; page: string }[] = [];
      if (files)
        for (const [index, entry] of batch.entries()) {
          if (
            !/\.(docx?|pdf|pptx?)$/i.test(entry.path) ||
            entry.kind === "Ответы"
          )
            continue;
          try {
            const [page] = await renderDocument(
              files.get(entry.path)!,
              entry.path.split(".").at(-1)!.toLowerCase(),
            );
            if (page && page.length < 3000000) samples.push({ index, page });
          } catch {
            /* A document without a preview can still be classified by path. */
          }
        }
      const { items } = await metered(this.db, cabinetId, "COURSE_PLAN", () =>
        this.openRouter.planCourse(batch, samples),
      );
      result.push(...items);
    }
    const suggested = result.map((row, i) => {
      const source = entries[i];
      const validRoute =
        typeof row.route === "string" &&
        [3, 4].includes(row.route.split("/").length) &&
        row.route.split("/").every((s) => s.trim() && s.length <= 160);
      return {
        ...source,
        route: validRoute ? row.route : source.route,
        kind:
          source.kind === "Ответы" ||
          isPresentation(source.path) ||
          (!/\.(docx?|pdf|json)$/i.test(source.path) && row.kind !== "Ответы")
            ? source.kind
            : row.kind,
      };
    });
    for (const entry of suggested) {
      if (entry.kind !== "Ответы") continue;
      const original = entries.find((e) => e.path === entry.path)!;
      const related = suggested.filter(
        (other, i) =>
          entries[i].route === original.route &&
          !["Материал", "Ответы"].includes(other.kind),
      );
      if (
        related.length &&
        related.every((item) => item.route === related[0].route)
      )
        entry.route = related[0].route;
    }
    return suggested;
  }
  async importArchive(
    cabinetId: string,
    id: string,
    version: number,
    data: unknown,
    patch?: unknown,
    progress?: (done: number, total: number) => void,
  ) {
    const course = await this.get(cabinetId, id);
    if (course.version !== version) this.staleVersion();
    const { manifest, files, assignments } = await this.readArchive(
      data,
      patch,
    );
    const outline = course.outline as Outline;
    const tests: Prisma.CourseTestCreateManyInput[] = [];
    const warnings: string[] = [];
    const total = assignments.length + files.size + 1;
    let done = 0;
    progress?.(done, total);
    let blocked = "";
    for (const { lesson, path, ext, kind, keys } of assignments) {
      try {
        const body = files.get(path)!;
        let questions: DraftQuestion[];
        if (ext === "json") {
          let input;
          try {
            input = JSON.parse(body.toString("utf8").replace(/^\uFEFF/, ""));
          } catch {
            throw new BadRequestException("Проверьте синтаксис JSON");
          }
          const result = validateTestDraft(input);
          if (!result.value)
            throw new BadRequestException(result.issues[0].message);
          questions = result.value.questions;
        } else {
          if (blocked) {
            warnings.push(path + " — " + blocked);
            continue;
          }
          const key = answerFor(
            path,
            keys,
            assignments
              .filter((a) => a.lesson === lesson && a.ext !== "json")
              .map((a) => a.path),
          );
          questions = (
            await documentTest(
              this.db,
              this.openRouter,
              cabinetId,
              body,
              ext,
              key ? { path: key, body: files.get(key)! } : undefined,
            )
          ).questions;
        }
        const homeworkId = randomUUID();
        const filename = path
          .split("/")
          .at(-1)!
          .replace(/\.[^.]+$/, "");
        const title = (
          filename.toLowerCase() === kind.toLowerCase()
            ? kind + " · " + lesson.title
            : kind + " · " + filename
        ).slice(0, 160);
        const test = {
          id: homeworkId,
          courseId: id,
          title,
          questions,
          durationMinutes: 0,
          availableUntil: null,
          isHomework: true,
        };
        await putObject(
          "courses/" +
            id +
            "/drafts/" +
            homeworkId +
            "/" +
            randomUUID() +
            ".json",
          Buffer.from(JSON.stringify(test)),
        );
        (lesson.homeworkIds ??= []).push(homeworkId);
        tests.push(test);
      } catch (e) {
        const reason =
          e instanceof HttpException
            ? e.message
            : "Не удалось обработать работу";
        if (
          e instanceof HttpException &&
          ([403, 429].includes(e.getStatus()) ||
            /OpenRouter.*(403|401|402|не настроен)/.test(reason))
        )
          blocked = reason;
        warnings.push(path + " — " + reason);
      } finally {
        progress?.(++done, total);
      }
    }
    const prefix = randomUUID() + "/";
    for (const section of manifest.sections)
      for (const lesson of lessons(section.children)) {
        lesson.lessonId = randomUUID();
        for (const file of lesson.materials) {
          if (file.type === "file") file.path = prefix + file.path;
          else if (file.sourcePath) file.sourcePath = prefix + file.sourcePath;
        }
      }
    const merged = {
      sections: [...outline.sections, ...manifest.sections],
      unclassified: [...outline.unclassified, ...manifest.unclassified],
    };
    const rows: Prisma.CourseAssetCreateManyInput[] = [];
    for (const [path, contents] of files) {
      rows.push({
        courseId: id,
        path: prefix + path,
        objectKey: await storeFile(id, contents),
      });
      progress?.(++done, total);
    }
    await putObject(
      "courses/" + id + "/versions/" + randomUUID() + ".json",
      Buffer.from(
        JSON.stringify({
          title: course.title,
          subject: course.subject,
          direction: course.direction,
          ...merged,
        }),
      ),
    );
    return this.db.$transaction(async (tx) => {
      const updated = await tx.course.updateManyAndReturn({
        where: { cabinetId, id, version },
        data: { outline: this.jsonOutline(merged), version: { increment: 1 } },
        select: fields,
      });
      if (!updated.length) this.staleVersion();
      const persisted = await tx.courseAsset.findMany({
        where: { courseId: id },
        select: { path: true },
      });
      const paths = new Set([
        ...persisted.map(({ path }) => path),
        ...rows.map((row) => row.path),
      ]);
      const validated = validateCourseBundle(
        {
          schemaVersion: 1,
          title: course.title,
          subject: course.subject,
          ...merged,
        },
        paths,
        { allowEmpty: true },
      );
      if (!validated.value)
        throw new UnprocessableEntityException({
          message: "Структура курса превышает допустимые размеры",
          issues: validated.issues,
        });
      if (tests.length) await tx.courseTest.createMany({ data: tests });
      await tx.courseAsset.createMany({
        data: rows,
      });
      return { ...updated[0], warnings, createdTests: tests.length };
    });
  }

  async upload(cabinetId: string, id: string, name: string, data: unknown) {
    await this.get(cabinetId, id);
    if (
      !Buffer.isBuffer(data) ||
      !data.length ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 160 ||
      /[\\/:\x00-\x1f]/.test(name) ||
      [".", ".."].includes(name.trim())
    ) {
      throw new BadRequestException("Проверьте имя и содержимое файла");
    }
    const objectKey = await storeFile(id, data);
    const path = randomUUID() + "/" + name.trim();
    await this.db.courseAsset.create({
      data: { courseId: id, path, objectKey },
    });
    return { path };
  }

  async download(cabinetId: string, id: string, path: string) {
    const asset = await this.db.courseAsset.findFirst({
      where: { courseId: id, path, course: { cabinetId } },
      select: { contents: true, objectKey: true },
    });
    if (!asset) throw new NotFoundException("Файл курса не найден");
    return asset;
  }

  private jsonOutline(outline: Outline): Prisma.InputJsonValue {
    return { sections: outline.sections, unclassified: outline.unclassified };
  }

  private staleVersion(): never {
    throw new ConflictException(
      "Курс изменился. Откройте актуальную версию и повторите действие.",
    );
  }

  private async readArchive(data: unknown, patch?: unknown) {
    if (!Buffer.isBuffer(data)) throw new BadRequestException("Выберите ZIP");
    try {
      return await planArchive(data, patch);
    } catch (e) {
      if (e instanceof CourseArchiveError)
        throw new UnprocessableEntityException(e.message);
      throw e;
    }
  }
}
