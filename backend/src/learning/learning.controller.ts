import { sealAiStudioCredentials } from "./ai-studio-credentials.js";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { UploadedFiles, UseInterceptors } from "@nestjs/common";
import { documentTest } from "./document-test.js";
import { metered, monthlyBudget, budgetPeriod } from "../learning/ai-limit.js";
import type {
  CourseBundle,
  CourseMaterial,
  CourseNode,
} from "./import-contracts.js";
import { randomUUID } from "node:crypto";
import { putObject, readObject, renderDocument } from "./bucket.js";
import {
  StreamableFile,
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnprocessableEntityException,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service.js";
import { field, sessionToken } from "../auth/session-http.js";
import { Database } from "../database.js";
import { validateCourseBundle, validateTestDraft } from "./import-contracts.js";
import { AiStudio } from "./ai-studio.js";
import {
  bankImportPrompt,
  courseArchivePrompt,
  testDraftPrompt,
} from "./prompts.js";

@Controller("learning")
export class LearningController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: Database,
    private readonly aiStudio: AiStudio,
  ) {}

  private async tutor(request: Request) {
    return this.auth.tutorCabinet(sessionToken(request));
  }

  @Get("ai/usage")
  async usage(@Req() request: Request) {
    const cabinetId = await this.tutor(request);
    const { plan, aiStudioSecret } = await this.db.cabinet.findUniqueOrThrow({
      where: { id: cabinetId },
      select: { plan: true, aiStudioSecret: true },
    });
    const { _sum } = await this.db.aiUsage.aggregate({
      where: { cabinetId, createdAt: { gte: budgetPeriod() } },
      _sum: { costMicros: true },
    });
    return {
      used: (_sum.costMicros ?? 0) / 1e6,
      limit: aiStudioSecret ? null : monthlyBudget(plan) / 1e6,
      personal: !!aiStudioSecret,
    };
  }

  @Post("ai/key")
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async saveKey(@Req() request: Request, @Body() body: unknown) {
    const cabinetId = await this.tutor(request);
    const key = field(body, "key", 0, 128);
    const folderId = key ? field(body, "folderId", 20, 20) : "";
    if (key && (!/^[a-zA-Z0-9_-]{20,128}$/.test(key) || key.startsWith("sk-or-")))
      throw new BadRequestException("Проверьте формат API-ключа Yandex AI Studio");
    if (key && !/^[a-z0-9]{20}$/.test(folderId))
      throw new BadRequestException("Проверьте ID каталога Yandex Cloud");
    await this.db.cabinet.update({
      where: { id: cabinetId },
      data: {
        aiStudioSecret: key ? sealAiStudioCredentials({ key, folderId }, cabinetId) : null,
      },
    });
    return { personal: !!key };
  }

  @Get("import-prompts")
  async prompts(@Req() request: Request) {
    await this.tutor(request);
    return {
      courseArchive: courseArchivePrompt,
      testDraft: testDraftPrompt,
      bankImport: bankImportPrompt,
    };
  }

  @Post("test-import-preview")
  @HttpCode(200)
  async previewTest(@Req() request: Request, @Body() body: unknown) {
    await this.tutor(request);
    const result = validateTestDraft(body);
    if (!result.value)
      throw new UnprocessableEntityException({
        message: "Проверьте JSON теста",
        issues: result.issues,
      });
    return result.value;
  }

  @Post("course-manifest-preview")
  @HttpCode(200)
  async previewCourse(@Req() request: Request, @Body() body: unknown) {
    await this.tutor(request);
    const result = validateCourseBundle(body);
    if (!result.value)
      throw new UnprocessableEntityException({
        message: "Проверьте манифест курса",
        issues: result.issues,
      });
    return result.value;
  }

  @Post("figures")
  async addFigure(@Req() request: Request, @Body() data: unknown) {
    const cabinetId = await this.tutor(request);
    if (
      !Buffer.isBuffer(data) ||
      !data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
    ) {
      throw new BadRequestException("Требуется рисунок PNG");
    }
    const imageId = randomUUID();
    await putObject("figures/" + cabinetId + "/" + imageId, data);
    return { imageId };
  }

  @Get("figures/:id")
  async figure(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const account = await this.auth.authenticate(sessionToken(request));
    const { cabinetId } = account;
    if (!cabinetId || account.mustChangePassword)
      throw new ForbiddenException();
    if (account.role === "STUDENT") {
      const delivery = await this.db.workDelivery.findFirst({
        where: {
          cabinetId,
          studentId: account.id,
          startedAt: { not: null },
          student: { archived: false },
          assignment: {
            OR: [
              { questions: { array_contains: [{ imageId: id }] } },
              { questions: { array_contains: [{ extraImages: [id] }] } },
            ],
          },
        },
        select: { id: true },
      });
      if (!delivery) throw new NotFoundException();
    } else await this.tutor(request);
    return new StreamableFile(
      await readObject("figures/" + cabinetId + "/" + id),
      { type: "image/png" },
    );
  }

  @Post("ai/document/:ext")
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: "task", maxCount: 1 },
        { name: "answer", maxCount: 1 },
      ],
      { limits: { files: 2, fields: 0, fileSize: 20_971_520 } },
    ),
  )
  async document(
    @Req() request: Request,
    @Param("ext") ext: string,
    @Body() body: unknown,
    @UploadedFiles()
    files?: {
      task?: { buffer: Buffer }[];
      answer?: { originalname: string; buffer: Buffer }[];
    },
  ) {
    const cabinetId = await this.tutor(request);
    const task = files?.task?.[0]?.buffer ?? body;
    const answer = files?.answer?.[0];
    if (!answer) throw new BadRequestException("Выберите файл с ответами");
    if (!answer.buffer.length)
      throw new BadRequestException("Файл ответов пуст");
    if (
      !["doc", "docx", "pdf"].includes(ext) ||
      !Buffer.isBuffer(task) ||
      !task.length
    )
      throw new BadRequestException("Выберите Word или PDF");
    return documentTest(this.db, this.aiStudio, cabinetId, task, ext, {
      path: answer.originalname,
      body: answer.buffer,
    });
  }

  @Post("ai/test-drafts")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async generateTest(@Req() request: Request, @Body() body: unknown) {
    const cabinetId = await this.tutor(request);
    const source = field(body, "source", 1, 24_000);
    const instructions = field(body, "instructions", 1, 2000);
    const { draft } = await metered(this.db, cabinetId, "TEST_DRAFT", () =>
      this.aiStudio.generateTestDraft(source, instructions),
    );

    return draft;
  }

  @Post("courses/:id/ai-chat")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async chat(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const cabinetId = await this.tutor(request);
    const question = field(body, "question", 1, 2000);
    const history = field(body, "history", 0, 8000);
    const sources =
      body && typeof body === "object" && "sources" in body
        ? body.sources
        : null;
    if (
      !Array.isArray(sources) ||
      sources.length > 30 ||
      sources.some(
        (path) => typeof path !== "string" || !/^\d+(\.\d+){0,6}$/.test(path),
      )
    ) {
      throw new BadRequestException("Проверьте список источников");
    }
    const course = await this.db.course.findFirst({
      where: { id, cabinetId },
      select: {
        title: true,
        subject: true,
        direction: true,
        outline: true,
        version: true,
      },
    });
    if (!course) throw new NotFoundException("Курс не найден");
    const input = body as Record<string, unknown>;
    if (input.version !== course.version)
      throw new BadRequestException("Курс изменился. Обновите страницу");
    const selected: string[] = sources;
    const materials: CourseMaterial[] = [];
    function collect(nodes: CourseNode[], prefix: string) {
      nodes.forEach((node, i) => {
        const key = prefix + "." + i;
        if (node.type === "folder") collect(node.children, key);
        else
          node.materials.forEach((material, index) => {
            const path = key + "." + index;
            if (
              selected.some(
                (source) => path === source || path.startsWith(source + "."),
              )
            )
              materials.push(material);
          });
      });
    }
    (course.outline as CourseBundle).sections.forEach((section, i) =>
      collect(section.children, String(i)),
    );
    if (sources.length && !materials.length)
      throw new BadRequestException("В выбранных источниках нет файлов");
    const pages: string[] = [];
    const context: string[] = [];
    for (const material of materials) {
      if (material.type === "text")
        context.push(material.title + "\n" + material.markdown);
      else {
        const asset = await this.db.courseAsset.findUnique({
          where: { courseId_path: { courseId: id, path: material.path } },
        });
        if (!asset) throw new NotFoundException("Материал не найден");
        const data = asset.objectKey
          ? await readObject(asset.objectKey)
          : Buffer.from(asset.contents!);
        const ext = material.path.split(".").pop()!.toLowerCase();
        if (["md", "txt", "json", "csv"].includes(ext))
          context.push(material.title + "\n" + data.toString("utf8"));
        else {
          const start = pages.length + 1;
          if (["png", "jpeg", "jpg", "webp"].includes(ext))
            pages.push(
              "data:image/" +
                (ext === "jpg" ? "jpeg" : ext) +
                ";base64," +
                data.toString("base64"),
            );
          else if (["pdf", "doc", "docx", "ppt", "pptx"].includes(ext))
            pages.push(...(await renderDocument(data, ext)));
          else
            throw new BadRequestException(
              "Недоступный формат для ИИ: " + material.title,
            );
          context.push(
            material.title + " · изображения " + start + "–" + pages.length,
          );
        }
      }
      if (
        pages.length > 40 ||
        pages.reduce((sum, page) => sum + page.length, 0) > 24_000_000 ||
        context.join("").length > 80000
      ) {
        throw new BadRequestException(
          "Выберите меньше материалов. Лимит — 40 страниц, 24 МБ изображений и 80 тысяч символов",
        );
      }
    }
    const payload = {
      course: course.title,
      subject: course.subject,
      direction: course.direction,
      question,
      history,
      sources: context,
    };
    const images = pages.length ? pages : undefined;
    if (input.mode === "test" || input.mode === "auto") {
      const automatic = input.mode === "auto";
      const current = input.current
        ? validateTestDraft({ questions: input.current }).value
        : undefined;
      if (!automatic && input.current && !current)
        throw new BadRequestException(
          "Проверьте текущие вопросы перед редактированием",
        );
      const { draft, answer } = automatic
        ? await metered(this.db, cabinetId, "COURSE_CHAT", () =>
            this.aiStudio.assistTestEditor(
              {
                ...payload,
                current: Array.isArray(input.current)
                  ? input.current.slice(0, 100)
                  : [],
              },
              images,
            ),
          )
        : {
            ...(await metered(this.db, cabinetId, "TEST_DRAFT", () =>
              this.aiStudio.generateTestDraft(
                JSON.stringify({ ...payload, current }),
                (current
                  ? "Верни весь тест с изменениями. "
                  : "Составь тест. ") + question,
                images,
              ),
            )),
            answer: undefined,
          };
      if (!draft) return { answer };
      if (current) {
        for (const question of draft.questions) {
          const original = current.questions.find(
            (item) =>
              item.text === question.text && item.type === question.type,
          );
          if (original?.imageId) question.imageId = original.imageId;
          if (original?.extraImages)
            question.extraImages = original.extraImages;
          if (original?.maxScore) question.maxScore = original.maxScore;
          if (original?.scoring) question.scoring = original.scoring;
        }
      }

      return {
        answer: answer ?? "Подготовлено вопросов: " + draft.questions.length,
        questions: draft.questions,
      };
    }
    const { answer } = await metered(this.db, cabinetId, "COURSE_CHAT", () =>
      this.aiStudio.answerCourse(payload, images),
    );

    return { answer };
  }
}
