import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Database } from "../database.js";
import type { OpenRouter } from "./openrouter.js";
import { renderDocument, putObject } from "./bucket.js";
import { keyedTest, numberedTasks } from "./keyed-test.js";
import { metered } from "./ai-limit.js";

export async function documentTest(
  db: Database,
  openRouter: OpenRouter,
  cabinetId: string,
  body: Buffer,
  ext: string,
  answer?: { path: string; body: Buffer },
) {
  const cabinet = await db.cabinet.findUnique({
    where: { id: cabinetId },
    select: { plan: true },
  });
  if (cabinet?.plan !== "PRO")
    throw new ForbiddenException(
      "Для распознавания ДЗ из Word или PDF нужен тариф Pro",
    );
  if (body.length > 20_971_520)
    throw new BadRequestException("Документ должен быть до 20 МБ");
  const { pages, pictures, texts } = await renderDocument(body, ext, true);
  const text = texts.join("\n");
  let keyText = "";
  let keys: string[] = [];
  if (answer) {
    const format = answer.path.split(".").at(-1)!.toLowerCase();
    if (["doc", "docx", "pdf"].includes(format)) {
      const rendered = await renderDocument(answer.body, format, true);
      keyText = rendered.texts.join("\n");
      if (
        rendered.pictures.length ||
        rendered.texts.some((t) => t.trim().length < 10)
      ) {
        keys = rendered.pages;
        keyText = "";
      }
    } else if (["txt", "md"].includes(format))
      keyText = answer.body.toString("utf8");
    else if (["png", "jpg", "jpeg"].includes(format))
      keys = [
        "data:image/" +
          (format === "png" ? "png" : "jpeg") +
          ";base64," +
          answer.body.toString("base64"),
      ];
    else
      throw new BadRequestException(
        "Сохраните ответы в PDF, Word, TXT, Markdown, PNG или JPEG",
      );
    if (!keys.length && !keyText.trim())
      throw new BadRequestException("Файл ответов пуст");
  }
  const tasks = numberedTasks(text);
  let direct = keyText && keyedTest(text, keyText, pictures);
  const size = [...pages, ...keys].reduce((sum, p) => sum + p.length, 0);
  if (
    !direct &&
    (pages.length > 12 ||
      keys.length > 12 ||
      size > 18_000_000 ||
      keyText.length > 60000)
  )
    throw new BadRequestException(
      "Работа: " +
        pages.length +
        " стр., изображения ключа: " +
        keys.length +
        " стр., всего " +
        (size / 1e6).toFixed(1) +
        " МБ после обработки, ключ: " +
        keyText.length +
        " символов. Лимиты: 12 страниц на документ, 18 МБ суммарно, 60 000 символов ключа.",
    );
  if (
    !answer &&
    tasks.length &&
    tasks.length <= 100 &&
    text.length < 60000 &&
    tasks.every((t, i) => t.number === i + 1 && t.text.length <= 12000) &&
    pictures.every((p) => p.task > 0 && p.task <= tasks.length) &&
    texts.every((t) => t.trim().length > 30)
  ) {
    const solved = await metered(db, cabinetId, "TEST_DRAFT", () =>
      openRouter.solveNumbered(tasks, pages),
    );
    direct = keyedTest(text, solved.keyText, pictures);
    if (!direct)
      throw new UnprocessableEntityException(
        "Не удалось сопоставить ответы ИИ с номерами заданий. Добавьте файл ответов в урок.",
      );
  }
  const { draft, figures } =
    direct ||
    (await metered(db, cabinetId, "TEST_DRAFT", () =>
      openRouter.importPages(
        pages,
        keys,
        pictures,
        keyText,
        tasks.map((t) => t.number),
      ),
    ));

  for (const [i, figure] of figures.entries()) {
    if (!Array.isArray(figure) || !figure.length) continue;
    const boxes = figure;
    if (boxes.length > 10)
      throw new UnprocessableEntityException(
        "Слишком много рисунков к вопросу",
      );
    for (const box of boxes) {
      if (!Array.isArray(box))
        throw new UnprocessableEntityException("Не удалось выделить рисунок");
      const [page, x, y, right, bottom] = box;
      if (
        box.length !== 5 ||
        !box.every(Number.isInteger) ||
        !pages[page - 1] ||
        x < 0 ||
        y < 0 ||
        right > 1000 ||
        bottom > 1000 ||
        right <= x ||
        bottom <= y
      ) {
        throw new UnprocessableEntityException(
          "Вопрос " +
            (i + 1) +
            ". Некорректная область рисунка на странице " +
            page +
            ".",
        );
      }
      const response = await fetch(
        (process.env.DOCUMENT_URL || "http://127.0.0.1:9071") +
          "/crop/" +
          box.slice(1).join("/"),
        {
          method: "POST",
          body: Buffer.from(pages[page - 1], "base64"),
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!response.ok)
        throw new UnprocessableEntityException("Не удалось выделить рисунок");
      const imageId = randomUUID();
      await putObject(
        "figures/" + cabinetId + "/" + imageId,
        Buffer.from(await response.arrayBuffer()),
      );
      const question = draft.questions[i];
      if (!question.imageId) question.imageId = imageId;
      else (question.extraImages ??= []).push(imageId);
    }
  }
  return draft;
}
