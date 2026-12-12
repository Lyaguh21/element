import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Database } from "../database.js";
import type { OpenRouter } from "./openrouter.js";
import { renderDocument, putObject } from "./bucket.js";
import { metered } from "./ai-limit.js";

export async function documentTest(
  db: Database,
  openRouter: OpenRouter,
  cabinetId: string,
  body: Buffer,
  ext: string,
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
  const pages = await renderDocument(body, ext);
  if (pages.length > 12 || pages.join("").length > 18_000_000)
    throw new BadRequestException(
      "Разделите документ на части до 12 страниц и 18 МБ после обработки",
    );
  const { draft, figures } = await metered(db, cabinetId, "TEST_DRAFT", () =>
    openRouter.importPages(pages),
  );

  for (const [i, figure] of figures.entries()) {
    if (!Array.isArray(figure) || !figure.length) continue;
    const [page, x, y, right, bottom] = figure;
    if (
      figure.length !== 5 ||
      !figure.every(Number.isInteger) ||
      !pages[page - 1] ||
      x < 0 ||
      y < 0 ||
      right > 1000 ||
      bottom > 1000 ||
      right <= x ||
      bottom <= y
    ) {
      throw new UnprocessableEntityException(
        "ИИ не смог выделить рисунок. Повторите импорт.",
      );
    }
    const response = await fetch(
      (process.env.DOCUMENT_URL || "http://127.0.0.1:9071") +
        "/crop/" +
        figure.slice(1).join("/"),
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
    draft.questions[i].imageId = imageId;
  }
  return draft;
}
