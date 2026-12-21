import type { Picture } from "./bucket.js";
import { validateTestDraft, type DraftQuestion } from "./import-contracts.js";

export function photoQuestion(text: string, reference?: string): DraftQuestion {
  return {
    type: "file_answer",
    text,
    reference: reference?.trim() || "Полное решение задания на фотографии.",
    rubric: "Проверьте ход решения, обоснование и итоговый ответ.",
  };
}

// Only override a model answer when a single numbered key can be mapped
// unambiguously to this question. In particular, options can be reordered.
export function applyKey(
  question: DraftQuestion,
  source: string,
  reference: string,
): DraftQuestion {
  if (question.type === "file_answer") return { ...question, reference };
  const key = reference.trim().replace(/^ответ\s*:\s*/iu, "");

  if (
    question.type === "single_choice" ||
    question.type === "multiple_choice"
  ) {
    const normalize = (s: string) =>
      s.trim().toLowerCase().replace(/\s+/gu, " ");
    const labels = [...source.matchAll(/^\s*([а-яёa-z]|\d+)[.)]\s*(.+)$/gimu)];
    const options = question.options.map(normalize);
    const tokens = options.includes(normalize(key))
      ? [key]
      : key.split(/\s*[,;]\s*/u);
    const correct = tokens.map((token) => {
      const value = normalize(token);
      const matches = labels.filter((m) => normalize(m[1]) === value);
      if (matches.length === 1)
        return options.indexOf(normalize(matches[0][2]));
      if (options.includes(value)) return options.indexOf(value);
      if (!labels.length && /^[а-яёa-z]$/iu.test(value)) {
        const alphabet = /[a-z]/iu.test(value)
          ? "abcdefghijklmnopqrstuvwxyz"
          : "абвгдежзиклмнопрстуфхцчшщэюя";
        const index = alphabet.indexOf(value);
        if (index >= 0 && index < options.length && index < 8) return index;
      }
      if (
        !matches.length &&
        /^[1-9]\d?$/.test(value) &&
        Number(value) <= options.length
      )
        return Number(value) - 1;
      return -1;
    });
    if (
      correct.every((i) => i >= 0) &&
      new Set(correct).size === correct.length
    )
      return {
        ...question,
        type: correct.length === 1 ? "single_choice" : "multiple_choice",
        correct,
      };
    return photoQuestion(
      [question.text, ...question.options].join("\n").slice(0, 12000),
      reference,
    );
  }
  if (question.type === "numeric" && /^[+-]?\d+(?:[,.]\d+)?$/u.test(key)) {
    const target = Number(key.replace(",", "."));
    if (Number.isFinite(target)) return { ...question, target };
  }
  if (
    question.type === "short_answer" &&
    key.length <= 200 &&
    !/[\n;]/.test(key) &&
    !key.includes(") ")
  )
    return { ...question, correct: [key] };
  if (question.type === "matching") {
    const pairs = key
      .toUpperCase()
      .split(/\s*[,;]\s*/u)
      .map((s) => /^([А-ЯЁ])\s*[-–—:]\s*(\d+)$/u.exec(s));
    if (pairs.length !== question.left.length || pairs.some((p) => !p))
      return question;
    const normalized = source
      .toUpperCase()
      .replace(/(?:^|\s)([А-ЯЁ]|\d+)[.)]\s*/gu, " $1 ")
      .replace(/\s+/gu, " ");
    const hasLabel = (label: string, value: string) =>
      (" " + normalized).includes(
        " " + label + " " + value.trim().toUpperCase().replace(/\s+/gu, " "),
      );
    const correct = question.left.map((value) => {
      const candidates = pairs.filter((pair) => hasLabel(pair![1], value));
      if (candidates.length !== 1) return -1;
      const matches = question.options.flatMap((option, i) =>
        hasLabel(candidates[0]![2], option) ? [i] : [],
      );
      return matches.length === 1 ? matches[0] : -1;
    });
    if (correct.every((n) => n >= 0)) return { ...question, correct };
  }
  return question;
}

export function numberedTasks(text: string) {
  const headings = [
    ...text.matchAll(
      /^(?:задание|вопрос|задача)\s*№?\s*(\d+)(?=[.\s):]|$)/gimu,
    ),
  ];
  return headings.map((m, i) => ({
    number: Number(m[1]),
    text: text.slice(m.index, headings[i + 1]?.index).trim(),
  }));
}

// Split only unambiguous numbered choices. Never infer a missing letter from its position.
function choices(text: string, key: string): DraftQuestion[] | undefined {
  const parts = [...text.matchAll(/^(\d+)\)\s*(.+)$/gm)];
  const keys = [
    ...key.matchAll(
      /(?:^|;)\s*(\d+)\)\s*([А-ЯЁ](?:\s*,\s*[А-ЯЁ])*)\s*(?=;|\.?$)/giu,
    ),
  ];
  if (!parts.length || parts.length !== keys.length) return;
  const questions: DraftQuestion[] = [];
  for (const [i, m] of parts.entries()) {
    if (keys[i][1] !== m[1]) return;
    const section = text
      .slice(m.index + m[0].length, parts[i + 1]?.index)
      .trim()
      .replace(/^ответ:?\s*$/gimu, "")
      .trim();
    const options = [...section.matchAll(/^([А-ЯЁ])\)[ \t]*(.+)$/gimu)];
    if (
      options.length < 2 ||
      section.split("\n").length !== options.length ||
      new Set(options.map((o) => o[2].trim())).size !== options.length
    )
      return;
    const correct = keys[i][2]
      .toUpperCase()
      .split(/\s*,\s*/)
      .map((letter) => options.findIndex((o) => o[1].toUpperCase() === letter));
    if (correct.includes(-1) || new Set(correct).size !== correct.length)
      return;
    questions.push({
      type: correct.length === 1 ? "single_choice" : "multiple_choice",
      text: m[2].trim(),
      options: options.map((o) => o[2].trim()),
      correct,
    });
  }
  return questions;
}

export function keyedTest(text: string, key: string, pictures: Picture[]) {
  const tasks = numberedTasks(text);
  if (
    !tasks.length ||
    tasks.some((t, i) => t.number !== i + 1) ||
    pictures.some((p) => !p.task || p.task > tasks.length)
  )
    return;
  const explicit = /^Задание\s+\d+/imu.test(key);
  const headers = [
    ...key.matchAll(
      explicit
        ? /^Задание\s+(\d+)[.:]?(?=\s)/gimu
        : /^(\d+)\.(?!\s*ответы)(?=\s)/gimu,
    ),
  ];
  // A key can have its own nested list numbered 1..N inside an answer.
  const anchors: RegExpMatchArray[] = [];
  for (const h of headers)
    if (Number(h[1]) === anchors.length + 1) anchors.push(h);
  if (anchors.length !== tasks.length) return;
  const questions: DraftQuestion[] = [];
  const figures: number[][][] = [];
  const sources: number[] = [];
  for (const [i, task] of tasks.entries()) {
    const reference = key
      .slice(anchors[i].index! + anchors[i][0].length, anchors[i + 1]?.index)
      .trim();
    if (!reference) return;
    const boxes = pictures
      .filter((p) => p.task === task.number)
      .map((p) => [p.page, ...p.box]);
    const split = !boxes.length && choices(task.text, reference);
    if (split) {
      sources.push(...split.map(() => task.number));
      questions.push(...split);
      figures.push(...split.map(() => []));
    } else {
      sources.push(task.number);
      questions.push(photoQuestion(task.text, reference));
      figures.push(boxes);
    }
  }
  const draft = validateTestDraft({ questions }).value;
  if (draft) return { draft, figures, sources };
}
