export type ImportIssue = { path: string; message: string };
type Validation<T> = { value?: T; issues: ImportIssue[] };
type RecordValue = Record<string, unknown>;

export type ScoringRule = "exact" | "ege_1err" | "per_item";
export type DraftQuestion = (
  | {
      type: "single_choice" | "multiple_choice";
      text: string;
      options: string[];
      correct: number[];
    }
  | { type: "sequence"; text: string; options: string[]; correct: number[] }
  | {
      type: "matching";
      text: string;
      left: string[];
      options: string[];
      correct: number[];
    }
  | {
      type: "fill_blank";
      text: string;
      options: string[];
      correct: string[];
      acceptedAnswers?: string[][];
    }
  | {
      type: "true_false";
      text: string;
      statements: string[];
      correct: number[];
    }
  | {
      type: "table";
      text: string;
      headers: string[];
      rows: string[][];
      correct: string[];
    }
  | { type: "short_answer"; text: string; correct: string[] }
  | { type: "numeric"; text: string; target: number; tolerance: number }
  | { type: "long_answer"; text: string; reference: string; rubric: string }
  | { type: "file_answer"; text: string; reference: string; rubric: string }
) & {
  imageId?: string;
  extraImages?: string[];
  maxScore?: number;
  scoring?: ScoringRule;
};
export type TestDraft = { questions: DraftQuestion[] };

export type CourseMaterial =
  | { type: "file"; hidden?: boolean; title: string; path: string }
  | {
      type: "text";
      hidden?: boolean;
      title: string;
      markdown: string;
      sourcePath?: string;
    };
export type CourseNode =
  | { type: "folder"; title: string; children: CourseNode[] }
  | {
      type: "lesson";
      lessonId?: string;
      homeworkId?: string;
      homeworkIds?: string[];

      title: string;
      materials: CourseMaterial[];
    };
export type CourseBundle = {
  schemaVersion: 1;
  title: string;
  subject: string;
  sections: Array<{ title: string; children: CourseNode[] }>;
  unclassified: Array<{ path: string; reason: string }>;
};

function record(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, maximum: number): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= maximum
  );
}

function strings(
  value: unknown,
  minimum: number,
  maximum: number,
  length: number,
): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= minimum &&
    value.length <= maximum &&
    value.every((entry) => text(entry, length))
  );
}

export function validateTestDraft(input: unknown): Validation<TestDraft> {
  if (
    !record(input) ||
    !Array.isArray(input.questions) ||
    !input.questions.length ||
    input.questions.length > 100
  ) {
    return {
      issues: [
        { path: "questions", message: "Ожидается от 1 до 100 вопросов" },
      ],
    };
  }
  const issues: ImportIssue[] = [];
  const questions: DraftQuestion[] = [];
  input.questions.forEach((question: unknown, index: number) => {
    const path = `questions[${index}]`;
    const report = (field: string, message: string) =>
      issues.push({ path: field ? `${path}.${field}` : path, message });
    if (!record(question) || !text(question.text, 12_000)) {
      report("text", "Укажите условие вопроса");
      return;
    }
    const { type, text: statement, options, correct } = question;
    const { maxScore, scoring } = question;
    if (
      maxScore !== undefined &&
      (typeof maxScore !== "number" ||
        !Number.isInteger(maxScore) ||
        maxScore < 1 ||
        maxScore > 100)
    ) {
      report("maxScore", "Укажите целый максимальный балл от 1 до 100");
      return;
    }
    if (
      scoring !== undefined &&
      scoring !== "exact" &&
      !(
        (scoring === "ege_1err" || scoring === "per_item") &&
        (type === "multiple_choice" ||
          type === "matching" ||
          type === "fill_blank" ||
          type === "table" ||
          type === "true_false" ||
          type === "sequence")
      )
    ) {
      report("scoring", "Эта схема начисления недоступна для выбранного типа");
      return;
    }
    const { imageId } = question;
    if (
      imageId !== undefined &&
      (typeof imageId !== "string" || !/^[a-f0-9-]{36}$/.test(imageId))
    ) {
      report("imageId", "Неверный идентификатор рисунка");
      return;
    }
    const extra = question.extraImages;
    if (
      extra !== undefined &&
      (!Array.isArray(extra) ||
        extra.length > 9 ||
        extra.some(
          (id) => typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id),
        ))
    ) {
      report("extraImages", "Проверьте рисунки");
      return;
    }
    const weight: Pick<
      DraftQuestion,
      "maxScore" | "scoring" | "imageId" | "extraImages"
    > = {
      ...(Array.isArray(extra) ? { extraImages: extra } : {}),
      ...(typeof imageId === "string" ? { imageId } : {}),
      ...(typeof maxScore === "number" ? { maxScore } : {}),
      ...(scoring === "exact" ||
      scoring === "ege_1err" ||
      scoring === "per_item"
        ? { scoring }
        : {}),
    };
    if (type === "fill_blank") {
      const count = statement.split("___").length - 1;
      const bank = options ?? [];
      const alternatives = question.acceptedAnswers;
      if (
        alternatives !== undefined &&
        (!Array.isArray(alternatives) ||
          alternatives.length !== count ||
          !alternatives.every(
            (row, i) =>
              strings(row, 1, 24, 800) &&
              Array.isArray(correct) &&
              row.includes(correct[i]),
          ))
      ) {
        report("correct", "Укажите допустимые ответы для каждого пропуска");
        return;
      }
      if (!count || count > 24 || !strings(correct, count, count, 800))
        report(
          "correct",
          "Укажите по одному ответу на каждый пропуск ___ (от 1 до 24)",
        );
      else if (
        !strings(bank, 0, 48, 800) ||
        new Set(bank).size !== bank.length ||
        (bank.length &&
          (alternatives?.flat() ?? correct).some(
            (word) => !bank.includes(word),
          ))
      )
        report(
          "options",
          "Укажите разные варианты и включите все правильные слова или оставьте список пустым",
        );
      else
        questions.push({
          type,
          text: statement,
          options: bank,
          correct,
          ...(alternatives === undefined
            ? {}
            : { acceptedAnswers: alternatives }),
          ...weight,
        });
      return;
    }
    if (type === "true_false") {
      const { statements } = question;
      if (
        !strings(statements, 1, 40, 4000) ||
        !Array.isArray(correct) ||
        correct.length !== statements.length ||
        !correct.every((n) => n === 0 || n === 1)
      )
        report(
          "correct",
          "Отметьте каждое утверждение как верное (1) или неверное (0)",
        );
      else
        questions.push({
          type,
          text: statement,
          statements,
          correct,
          ...weight,
        });
      return;
    }
    if (type === "table") {
      const { headers, rows } = question;
      if (
        !strings(headers, 1, 12, 400) ||
        !Array.isArray(rows) ||
        !rows.length ||
        rows.length > 30 ||
        !rows.every(
          (row) =>
            Array.isArray(row) &&
            row.length === headers.length &&
            row.every((cell) => cell === "" || text(cell, 800)),
        )
      ) {
        report(
          "rows",
          "Укажите заголовки и одинаковое число ячеек в каждой строке. До 12 столбцов и 30 строк",
        );
        return;
      }
      const count = rows.flat().filter((c) => c === "").length;
      if (!count || count > 100 || !strings(correct, count, count, 800))
        report(
          "correct",
          "Укажите ответы для всех пустых ячеек по строкам (от 1 до 100)",
        );
      else
        questions.push({
          type,
          text: statement,
          headers,
          rows,
          correct,
          ...weight,
        });
      return;
    }
    if (type === "numeric") {
      const { target, tolerance } = question;
      if (
        typeof target !== "number" ||
        !Number.isFinite(target) ||
        typeof tolerance !== "number" ||
        !Number.isFinite(tolerance) ||
        tolerance < 0
      ) {
        report("target", "Укажите число и допустимую абсолютную погрешность");
      } else
        questions.push({ type, text: statement, target, tolerance, ...weight });
      return;
    }
    if (type === "long_answer" || type === "file_answer") {
      const { reference = "", rubric = "" } = question;
      if (
        (reference !== "" && !text(reference, 12_000)) ||
        (rubric !== "" && !text(rubric, 4000))
      )
        report("rubric", "Проверьте длину эталона ответа и критериев");
      else
        questions.push({ type, text: statement, reference, rubric, ...weight });
      return;
    }
    if (type === "short_answer") {
      if (
        !strings(correct, 1, 24, 800) ||
        (options !== undefined && (!Array.isArray(options) || options.length))
      ) {
        report(
          "correct",
          "Укажите допустимые ответы строками, без вариантов выбора",
        );
        return;
      }
      questions.push({ type, text: statement, correct, ...weight });
      return;
    }
    if (
      type !== "single_choice" &&
      type !== "multiple_choice" &&
      type !== "sequence" &&
      type !== "matching"
    ) {
      report("type", "Неизвестный тип вопроса");
      return;
    }
    if (
      !strings(options, 2, 24, 4000) ||
      new Set(options.map((value) => value.trim())).size !== options.length
    ) {
      report("options", "Укажите от 2 до 24 различных вариантов");
      return;
    }
    const left = question.left;
    if (type === "matching" && !strings(left, 2, 24, 4000)) {
      report("left", "Укажите от 2 до 24 элементов левого столбца");
      return;
    }
    if (
      !Array.isArray(correct) ||
      correct.length < (type === "single_choice" ? 1 : 2) ||
      (type === "single_choice" && correct.length !== 1) ||
      (type === "sequence" && correct.length !== options.length) ||
      (type === "matching" &&
        Array.isArray(left) &&
        correct.length !== left.length) ||
      (type !== "matching" && new Set(correct).size !== correct.length) ||
      !correct.every(
        (item) => Number.isInteger(item) && item >= 0 && item < options.length,
      )
    ) {
      report(
        "correct",
        type === "matching"
          ? "Укажите индекс справа для каждой строки слева, начиная с нуля"
          : "Используйте уникальные индексы правильных вариантов с нуля",
      );
      return;
    }
    if (type === "matching" && Array.isArray(left))
      questions.push({
        type,
        text: statement,
        left,
        options,
        correct,
        ...weight,
      });
    else if (type !== "matching")
      questions.push({ type, text: statement, options, correct, ...weight });
  });
  return issues.length ? { issues } : { value: { questions }, issues };
}

function relativeArchivePath(value: unknown): value is string {
  return (
    text(value, 500) &&
    !/[\\:\u0000-\u001f\u007f]/u.test(value) &&
    value
      .split("/")
      .every(
        (part) =>
          !!part && part === part.trim() && part !== "." && part !== "..",
      )
  );
}

export function validateCourseBundle(
  input: unknown,
  archiveEntries?: ReadonlySet<string>,
  { allowEmpty = false } = {},
): Validation<CourseBundle> {
  if (
    !record(input) ||
    input.schemaVersion !== 1 ||
    !text(input.title, 160) ||
    !text(input.subject, 80) ||
    !Array.isArray(input.sections) ||
    (!allowEmpty && !input.sections.length) ||
    input.sections.length > 100 ||
    !Array.isArray(input.unclassified) ||
    input.unclassified.length > 1000
  ) {
    return {
      issues: [
        {
          path: "",
          message:
            "Манифест курса должен содержать версию 1, название, предмет, разделы и список нераспределённых файлов",
        },
      ],
    };
  }
  const issues: ImportIssue[] = [];
  let nodes = 0;
  function archivePath(path: unknown, location: string) {
    if (!relativeArchivePath(path))
      issues.push({
        path: location,
        message: "Ожидается безопасный относительный путь внутри ZIP",
      });
    else if (archiveEntries && !archiveEntries.has(path))
      issues.push({ path: location, message: "Файл отсутствует в архиве" });
  }
  function checkChildren(children: unknown, location: string, depth: number) {
    if (
      !Array.isArray(children) ||
      (!allowEmpty && !children.length) ||
      children.length > 100 ||
      depth > 5
    ) {
      issues.push({
        path: location,
        message: "Ожидается от 1 до 100 элементов, не глубже пяти уровней",
      });
      return;
    }
    children.forEach((node: unknown, index: number) => {
      const path = `${location}[${index}]`;
      if (++nodes > 1000) {
        if (nodes === 1001)
          issues.push({ path, message: "Слишком много элементов курса" });
      } else if (!record(node) || !text(node.title, 160)) {
        issues.push({ path, message: "Укажите название элемента" });
      } else if (node.type === "folder") {
        checkChildren(node.children, `${path}.children`, depth + 1);
      } else if (
        node.type === "lesson" &&
        Array.isArray(node.materials) &&
        node.materials.length <= 100
      ) {
        if (
          node.homeworkId !== undefined &&
          (typeof node.homeworkId !== "string" ||
            !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(
              node.homeworkId,
            ))
        ) {
          issues.push({ path, message: "Некорректная ссылка на ДЗ" });
        }
        if (
          node.homeworkIds !== undefined &&
          (!Array.isArray(node.homeworkIds) ||
            node.homeworkIds.some(
              (id) =>
                typeof id !== "string" ||
                !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id),
            ))
        )
          issues.push({ path, message: "Некорректные ссылки на работы" });
        node.materials.forEach((item: unknown, materialIndex: number) => {
          const location = `${path}.materials[${materialIndex}]`;
          if (!record(item) || !text(item.title, 160))
            issues.push({
              path: location,
              message: "Укажите название материала",
            });
          else if (
            item.hidden !== undefined &&
            typeof item.hidden !== "boolean"
          )
            issues.push({
              path: location,
              message: "Проверьте видимость файла",
            });
          else if (item.type === "file")
            archivePath(item.path, `${location}.path`);
          else if (item.type !== "text" || !text(item.markdown, 100_000))
            issues.push({
              path: location,
              message: "Укажите файл или текст в Markdown",
            });
          else if (item.sourcePath !== undefined)
            archivePath(item.sourcePath, `${location}.sourcePath`);
        });
      } else
        issues.push({
          path,
          message: "Ожидается папка или урок с массивом материалов",
        });
    });
  }
  input.sections.forEach((section: unknown, index: number) => {
    const path = `sections[${index}]`;
    if (!record(section) || !text(section.title, 160))
      issues.push({ path, message: "Укажите название раздела" });
    else checkChildren(section.children, `${path}.children`, 1);
  });
  input.unclassified.forEach((entry: unknown, index: number) => {
    const path = `unclassified[${index}]`;
    if (!record(entry) || !text(entry.reason, 500))
      issues.push({
        path,
        message: "Укажите причину, по которой файл не распределён",
      });
    else archivePath(entry.path, `${path}.path`);
  });
  return issues.length ? { issues } : { value: input as CourseBundle, issues };
}

export function lessonDone(
  id: string,
  tasks: string[],
  completed: string[],
  submitted: Set<string>,
) {
  return tasks.length
    ? tasks.every((key) => submitted.has(key))
    : completed.includes(id);
}

export function workIds(node: Extract<CourseNode, { type: "lesson" }>) {
  return [
    ...(node.homeworkId ? [node.homeworkId] : []),
    ...(node.homeworkIds ?? []),
  ];
}

// The date is stored at UTC midnight. The last available instant is 23:59:59.999 Moscow time.
export function homeworkDeadline(date: Date | null) {
  return date ? new Date(date.getTime() + 21 * 3600000 - 1) : null;
}
