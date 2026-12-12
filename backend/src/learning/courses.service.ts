import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { storeFile, putObject } from "./bucket.js";
import { randomUUID } from "node:crypto";
import { Database } from "../database.js";
import type { Prisma } from "../generated/prisma/client.js";
import { readCourseArchive, CourseArchiveError } from "./course-archive.js";
import { HttpException } from "@nestjs/common";
import { OpenRouter } from "./openrouter.js";
import { documentTest } from "./document-test.js";
import type { CourseNode, DraftQuestion } from "./import-contracts.js";
import { validateCourseBundle, validateTestDraft } from "./import-contracts.js";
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

function homeworkSources(manifest: CourseBundle, files: Map<string, Buffer>) {
  const assignments: {
    lesson: Extract<CourseNode, { type: "lesson" }>;
    sources: { path: string; ext: string; questions?: DraftQuestion[] }[];
  }[] = [];
  for (const section of manifest.sections)
    for (const folder of section.children) {
      if (folder.type !== "folder") continue;
      for (const lesson of folder.children) {
        if (lesson.type !== "lesson") continue;
        const sources = [];
        for (const material of lesson.materials) {
          if (material.type !== "file") continue;
          const filename = material.path.split("/").at(-1)!;
          const match =
            /^(?:дз|домашнее[ _-]+задание|homework)(?:[ _№-]+.*)?\.(docx?|pdf|json)$/iu.exec(
              filename,
            );
          if (!match) continue;
          material.hidden = true;
          const ext = match[1].toLowerCase();
          const path = material.path;
          const data = files.get(path)!;
          if (ext === "json") {
            let input: unknown;
            try {
              input = JSON.parse(data.toString("utf8").replace(/^\uFEFF/, ""));
            } catch {
              throw new BadRequestException(
                path + " — проверьте синтаксис JSON",
              );
            }
            const result = validateTestDraft(input);
            if (!result.value)
              throw new BadRequestException(
                path + " — " + result.issues[0].message,
              );
            sources.push({ path, ext, questions: result.value.questions });
          } else {
            if (data.length > 20_971_520)
              throw new BadRequestException(
                path + " — документ должен быть до 20 МБ",
              );
            sources.push({ path, ext });
          }
        }
        if (sources.length) assignments.push({ lesson, sources });
      }
    }
  return assignments;
}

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
    if (lesson.homeworkId) throw new ConflictException("У урока уже есть ДЗ");
    const homeworkId = randomUUID();
    lesson.homeworkId = homeworkId;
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
          questions: [],
          durationMinutes: 0,
          title: ("ДЗ · " + lesson.title).slice(0, 160),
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
    const homeworkIds = new Set<string>();
    const oldText = new Map<string, number>();
    function visit(
      nodes: CourseBundle["sections"][number]["children"],
      original: boolean,
    ) {
      for (const node of nodes) {
        if (node.type === "folder") {
          visit(node.children, original);
          continue;
        }
        if (node.homeworkId) {
          if (original) homeworkIds.add(node.homeworkId);
          else if (!homeworkIds.delete(node.homeworkId))
            throw new BadRequestException("Создайте отдельное ДЗ для урока");
        }
        if (!original && !node.lessonId) node.lessonId = randomUUID();
        for (const material of node.materials) {
          if (material.type !== "text") continue;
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
    const { manifest, files } = await this.readArchive(data);
    const assignments = homeworkSources(manifest, files);
    return {
      homeworkCount: assignments.length,
      documents: assignments.flatMap((a) =>
        a.sources.filter((s) => s.ext !== "json").map((s) => s.path),
      ),
      outline: {
        sections: manifest.sections,
        unclassified: manifest.unclassified,
      },
      fileCount: files.size,
    };
  }

  async importArchive(
    cabinetId: string,
    id: string,
    version: number,
    data: unknown,
  ) {
    const course = await this.get(cabinetId, id);
    if (course.version !== version) this.staleVersion();
    const { manifest, files } = await this.readArchive(data);
    const outline = course.outline as Outline;
    const tests: Prisma.CourseTestCreateManyInput[] = [];
    for (const { lesson, sources } of homeworkSources(manifest, files)) {
      const questions: DraftQuestion[] = [];
      for (const { path, ext, questions: parsed } of sources) {
        try {
          const data = files.get(path)!;
          if (parsed) questions.push(...parsed);
          else {
            const test = await documentTest(
              this.db,
              this.openRouter,
              cabinetId,
              data,
              ext,
            );
            questions.push(...test.questions);
          }
          if (questions.length > 100)
            throw new BadRequestException(
              "В одном ДЗ может быть до 100 вопросов",
            );
        } catch (error) {
          if (error instanceof HttpException)
            throw new HttpException(
              path + " — " + error.message,
              error.getStatus(),
            );
          throw error;
        }
      }
      const homeworkId = randomUUID();
      lesson.homeworkId = homeworkId;
      const test = {
        id: homeworkId,
        courseId: id,
        title: ("ДЗ · " + lesson.title).slice(0, 160),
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
      tests.push(test);
    }
    const prefix = randomUUID() + "/";
    for (const section of manifest.sections) {
      for (const folder of section.children) {
        if (folder.type !== "folder") continue;
        for (const lesson of folder.children) {
          if (lesson.type !== "lesson") continue;
          lesson.lessonId = randomUUID();
          for (const file of lesson.materials) {
            if (file.type === "file") file.path = prefix + file.path;
            else if (file.sourcePath)
              file.sourcePath = prefix + file.sourcePath;
          }
        }
      }
    }
    const merged = {
      sections: [...outline.sections, ...manifest.sections],
      unclassified: [...outline.unclassified, ...manifest.unclassified],
    };
    const rows: Prisma.CourseAssetCreateManyInput[] = [];
    for (const [path, contents] of files)
      rows.push({
        courseId: id,
        path: prefix + path,
        objectKey: await storeFile(id, contents),
      });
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
      return updated[0];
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

  private async readArchive(data: unknown) {
    if (!Buffer.isBuffer(data))
      throw new BadRequestException(
        "Загрузите ZIP с Content-Type: application/zip",
      );
    try {
      const result = await readCourseArchive(data);
      if (
        result.manifest.sections.some((section) =>
          section.children.some(
            (folder) =>
              folder.type === "folder" &&
              folder.children.some(
                (lesson) =>
                  lesson.type === "lesson" &&
                  lesson.materials.some(
                    (file) => file.type === "text" && !file.sourcePath,
                  ),
              ),
          ),
        )
      ) {
        throw new CourseArchiveError("Материалы уроков должны быть файлами");
      }
      if (
        result.manifest.sections.some((section) =>
          section.children.some(
            (folder) =>
              folder.type === "folder" &&
              folder.children.some(
                (lesson) => lesson.type === "lesson" && lesson.homeworkId,
              ),
          ),
        )
      )
        throw new CourseArchiveError(
          "Вместо homeworkId положите файл ДЗ.docx в папку урока",
        );
      if (
        result.manifest.unclassified.length ||
        [...result.files.keys()].some(
          (path) => path.length > 463 || path.split("/").length !== 4,
        ) ||
        result.manifest.sections.some((section) =>
          section.children.some(
            (node) =>
              node.type !== "folder" ||
              node.children.some((child) => child.type !== "lesson"),
          ),
        )
      ) {
        throw new CourseArchiveError(
          "Структура ZIP должна быть такой: раздел → подраздел → урок → файлы",
        );
      }
      return result;
    } catch (error) {
      if (error instanceof CourseArchiveError)
        throw new UnprocessableEntityException({
          message: error.message,
          issues: error.issues,
        });
      throw error;
    }
  }
}
