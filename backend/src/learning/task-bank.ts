import { CourseArchiveError, readZipFiles } from "./course-archive.js";

const kinds = new Set([
  "single",
  "multiple",
  "short",
  "number",
  "matching",
  "sequence",
  "extended_text",
  "extended_file",
]);
const checks = new Set(["auto", "ai", "manual"]);
const rules = new Set(["exact", "ege_1err", "per_item"]);
const exams = new Set(["EGE", "OGE"]);
type RecordValue = Record<string, unknown>;

function record(value: unknown): value is RecordValue {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max && !!value.trim();

function imageMime(bytes: Buffer) {
  if (bytes.length < 12) return "";
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "image/png";
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])))
    return "image/jpeg";
  if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  if (["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6)))
    return "image/gif";
  return "";
}

export async function readTaskBank(body: unknown) {
  const files = Buffer.isBuffer(body)
    ? await readZipFiles(body)
    : new Map<string, Buffer>();
  let document: unknown = body;
  if (Buffer.isBuffer(body)) {
    const candidates = [...files.keys()].filter(
      (name) => !name.includes("/") && name.toLowerCase().endsWith(".json"),
    );
    if (candidates.length !== 1)
      throw new CourseArchiveError(
        "В корне ZIP должен быть один JSON-файл с заданиями",
      );
    const [manifest] = candidates;
    try {
      document = JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(files.get(manifest)),
      );
    } catch {
      throw new CourseArchiveError(
        "JSON с заданиями должен быть записан в UTF-8",
      );
    }
    files.delete(manifest);
  }
  if (
    !record(document) ||
    !Array.isArray(document.tasks) ||
    !document.tasks.length ||
    document.tasks.length > 400
  ) {
    throw new CourseArchiveError(
      "Ожидается объект с массивом tasks от 1 до 400 заданий",
    );
  }

  const collected = new Map<
    string,
    { path: string; mime: string; contents: Uint8Array<ArrayBuffer> }
  >();
  const ids = new Set<string>();
  const issues: { path: string; message: string }[] = [];
  const entries = document.tasks.flatMap((task: unknown, index) => {
    const error = (suffix: string, message: string) =>
      issues.push({ path: `tasks[${index}]${suffix}`, message });
    if (!record(task)) {
      error("", "Ожидается объект задания");
      return [];
    }
    const externalId =
      typeof task.id === "number" && Number.isSafeInteger(task.id)
        ? String(task.id)
        : task.id;
    const {
      subject,
      exam,
      type,
      check,
      topic,
      variants,
      max_score,
      scoring,
      kim_number,
    } = task;
    if (!text(externalId, 120) || ids.has(externalId.trim())) {
      error(".id", "Укажите уникальный ID длиной до 120 символов");
      return [];
    }
    ids.add(externalId.trim());
    if (!text(subject, 80) || typeof exam !== "string" || !exams.has(exam)) {
      error(".subject", "Укажите предмет и экзамен EGE или OGE");
      return [];
    }
    if (
      typeof type !== "string" ||
      !kinds.has(type) ||
      typeof check !== "string" ||
      !checks.has(check)
    ) {
      error(".type", "Некорректный тип задания или способ проверки");
      return [];
    }
    if (
      (topic !== undefined && typeof topic !== "string") ||
      (typeof topic === "string" && topic.length > 160)
    )
      error(".topic", "Тема должна содержать до 160 символов");
    if (
      kim_number !== undefined &&
      (typeof kim_number !== "number" ||
        !Number.isSafeInteger(kim_number) ||
        kim_number < 1)
    )
      error(".kim_number", "Укажите целый положительный номер");
    if (
      max_score !== undefined &&
      (typeof max_score !== "number" ||
        !Number.isSafeInteger(max_score) ||
        max_score < 1 ||
        max_score > 100)
    )
      error(
        ".max_score",
        "Максимальный балл должен быть целым числом от 1 до 100",
      );
    if (
      scoring !== undefined &&
      (typeof scoring !== "string" || !rules.has(scoring))
    )
      error(".scoring", "Неизвестная схема начисления");
    const alternates = Array.isArray(variants) ? variants : [];
    if (
      variants !== undefined &&
      (!Array.isArray(variants) || variants.length > 60)
    )
      error(".variants", "Ожидается до 60 вариантов");
    const content = (value: unknown, suffix: string) => {
      if (!record(value)) {
        error(suffix, "Ожидается объект варианта");
        return;
      }
      for (const label of ["text", "solution"] as const) {
        if (value[label] !== undefined && !text(value[label], 12_000))
          error(
            suffix + "." + label,
            "Ожидается текст длиной до 12 000 символов",
          );
      }
      for (const label of ["options", "matching_left"] as const) {
        const options = value[label];
        if (
          options !== undefined &&
          (!Array.isArray(options) ||
            options.length > 60 ||
            !options.every((item) => text(item, 4000)))
        ) {
          error(suffix + "." + label, "Ожидается до 60 строк");
        }
      }
      const images = value.images;
      if (images === undefined) return;
      if (!Array.isArray(images) || images.length > 20) {
        error(suffix + ".images", "Ожидается до 20 имён изображений");
        return;
      }
      for (const image of images) {
        if (
          !text(image, 240) ||
          image === "." ||
          image === ".." ||
          /[\\/:\u0000-\u001f\u007f]/u.test(image)
        ) {
          error(
            suffix + ".images",
            "Ожидается имя изображения из папки images",
          );
          continue;
        }
        const path = "images/" + image;
        if (collected.has(path)) continue;
        const file = files.get(path);
        const mime = file && imageMime(file);
        if (!file || !mime) {
          error(
            suffix + ".images",
            "Отсутствует допустимое изображение " + image,
          );
          continue;
        }
        collected.set(path, { path, mime, contents: Uint8Array.from(file) });
      }
    };
    content(task, "");
    alternates.forEach((variant, pos) =>
      content(variant, ".variants[" + pos + "]"),
    );
    const statement = text(task.text, 12_000)
      ? task.text
      : alternates
          .map((item) => (record(item) ? item.text : undefined))
          .find((value) => text(value, 12_000));
    if (!text(statement, 12_000)) {
      error(".text", "Укажите условие задания или варианта");
      return [];
    }
    return [
      {
        externalId: externalId.trim(),
        subject: subject.trim(),
        exam,
        kind: type,
        topic: typeof topic === "string" ? topic.trim() : "",
        statement,
        body: task,
      },
    ];
  });
  if (issues.length)
    throw new CourseArchiveError("Проверьте исходный банк заданий", issues);
  return { entries, assets: [...collected.values()] };
}
