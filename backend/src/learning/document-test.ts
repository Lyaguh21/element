import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Database } from "../database.js";
import type { OpenRouter } from "./openrouter.js";
import { renderDocument, putObject } from "./bucket.js";
import { applyKey, keyedTest, numberedTasks } from "./keyed-test.js";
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
  if (answer && (answer.body.length > 20_971_520 || answer.body.equals(body)))
    throw new BadRequestException(
      "Выберите отдельный файл с ответами до 20 МБ",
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
        // Keep the text layer for exact key matching alongside scanned pages.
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
  const numbered = numberedTasks(text);
  const tasks =
    numbered.every((t, i) => t.number === i + 1 && t.text.length <= 12000) &&
    numbered.length <= 100
      ? numbered
      : [];
  const local =
    keyText && tasks.length ? keyedTest(text, keyText, pictures) : undefined;
  const direct =
    local && local.draft.questions.every((q) => q.type !== "file_answer")
      ? local
      : undefined;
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
  const imported =
    direct ??
    (await metered(db, cabinetId, "TEST_DRAFT", () =>
      openRouter.importPages(
        pages,
        keys,
        pictures,
        keyText,
        tasks,
        text.length <= 60000 ? texts : [],
      ),
    ));
  const { draft, figures } = imported;
  // Exact numbered choice keys and original diagrams take precedence over model guesses.
  if (local && !direct) {
    const questions: typeof draft.questions = [];
    const boxes: typeof figures = [];
    const replaced = new Set<number>();
    for (const [i, question] of draft.questions.entries()) {
      const number = imported.sources[i];
      const task = tasks.find((t) => t.number === number);
      if (!task) {
        questions.push(question);
        boxes.push(figures[i]);
        continue;
      }
      const indices = local.sources.flatMap((n, index) =>
        n === task.number ? [index] : [],
      );
      const original = local.draft.questions[indices[0]];
      if (original.type !== "file_answer") {
        if (replaced.has(task.number)) continue;
        replaced.add(task.number);
        const related = imported.sources.flatMap((n, index) =>
          n === task.number ? [figures[index]] : [],
        );
        for (const [part, index] of indices.entries()) {
          questions.push(local.draft.questions[index]);
          // Preserve vector diagrams found only by the model, including
          // a shared illustration for several lettered subquestions.
          boxes.push(
            related.length === indices.length ? related[part] : related.flat(),
          );
        }
      } else {
        const single =
          imported.sources.filter((n) => n === task.number).length === 1;
        questions.push(
          single ? applyKey(question, task.text, original.reference) : question,
        );
        boxes.push(figures[i]);
      }
    }
    if (questions.length > 100)
      throw new BadRequestException(
        "В работе больше 100 вопросов. Разделите документ.",
      );
    draft.questions = questions;
    figures.splice(0, figures.length, ...boxes);
  }
  const saved = new Map<string, string>();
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
      const key = box.join("/");
      let imageId = saved.get(key);
      if (!imageId) {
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
        imageId = randomUUID();
        await putObject(
          "figures/" + cabinetId + "/" + imageId,
          Buffer.from(await response.arrayBuffer()),
        );
        saved.set(key, imageId);
      }
      const question = draft.questions[i];
      if (!question.imageId) question.imageId = imageId;
      else (question.extraImages ??= []).push(imageId);
    }
  }
  return draft;
}
