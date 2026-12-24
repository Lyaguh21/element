import type { Picture } from "./bucket.js";
import { validateTestDraft, type DraftQuestion } from "./import-contracts.js";

export function normalizeFormula(text: string) {
  return text.replace(
    /(?<!\$)\$\\(?:text|mathrm)\{((?:[A-Z][a-z]?)+)\}\\?_(?:\{(\d+)\}|(\d+))\$(?!\$)/gu,
    (_, symbol, grouped, plain) =>
      symbol + (grouped ?? plain).replace(/\d/g, (d: string) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]),
  );
}

// Recover a single labelled choice only when the source and key agree.
function recoverChoice(source: string, key: string) {
  const lines = source.trim().split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const options = lines.map((line) => /^([А-ЯЁA-Z]|\d+)(?:\)|\.(?!\d))\s*(.+)$/iu.exec(line));
  const first = options.findIndex(Boolean);
  if (first < 1 || options.length - first < 2) return;
  const rows = options.slice(first);
  if (rows.some((row) => !row)) return;
  const labels = rows.map((row) => row![1].toUpperCase());
  if (new Set(labels).size !== labels.length) return;
  const stem = lines.slice(0, first).join("\n");
  if (labels.some((label) => /^\d+$/u.test(label)) && !/выбер|вариант/iu.test(stem)) return;
  if (/обоснуйте|объясните|докажите|нарисуйте|покажите решение/iu.test(stem)) return;
  const correct = key.toUpperCase().split(/\s*[,;]\s*/u).map((label) => labels.indexOf(label));
  return validateTestDraft({ questions: [{
    type: correct.length === 1 ? "single_choice" : "multiple_choice",
    text: normalizeFormula(stem),
    options: rows.map((row) => normalizeFormula(row![2])),
    correct,
  }] }).value?.questions[0];
}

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
  const key = reference.trim().replace(/^ответ\s*:\s*/iu, "");
  const choiceKey = key.replace(/^([а-яёa-z]|\d+)[.)]$/iu, "$1");
  if (question.type === "file_answer")
    return recoverChoice(source, choiceKey) ?? { ...question, reference };

  if (
    question.type === "single_choice" ||
    question.type === "multiple_choice"
  ) {
    const normalize = (s: string) =>
      normalizeFormula(s).trim().toLowerCase().replace(/\s+/gu, " ");
    const labels = [...source.matchAll(/^\s*([а-яёa-z]|\d+)[.)]\s*(.+)$/gimu)];
    const options = question.options.map(normalize);
    const tokens = options.includes(normalize(choiceKey))
      ? [choiceKey]
      : choiceKey.split(/\s*[,;]\s*/u);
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
      .replace(/\s*\([^()]*\)[.!]?\s*$/u, "")
      .split(/\s*[,;]\s*/u)
      .map((s) => /^([А-ЯЁ])\s*[-–—:]\s*(\d+)$/u.exec(s));
    if (pairs.length === question.left.length && !pairs.some((p) => !p)) {
      const normalize = (value: string) =>
        value.normalize("NFKC").toUpperCase().replace(/\s+/gu, "");
      const entries = [...source.matchAll(/^([А-ЯЁ]|\d+)(?:[.)][ \t]*|[ \t]*\n)([^\n]+)$/gimu)];
      const inline = source.normalize("NFKC").toUpperCase().replace(/(?:^|\s)([А-ЯЁ]|\d+)[.)]\s*/gu, " $1 ").replace(/\s+/gu, " ");
      const hasLabel = (label: string, value: string) =>
        entries.some((entry) => entry[1].toUpperCase() === label && normalize(entry[2]) === normalize(value)) ||
        inline.includes(" " + label + " " + value.normalize("NFKC").trim().toUpperCase().replace(/\s+/gu, " "));
      const correct = question.left.map((value) => {
        const candidates = pairs.filter((pair) => hasLabel(pair![1], value));
        if (candidates.length !== 1) return -1;
        const matches = question.options.flatMap((option, i) =>
          hasLabel(candidates[0]![2], option) ? [i] : [],
        );
        return matches.length === 1 ? matches[0] : -1;
      });
      if (correct.every((n) => n >= 0)) return { ...question, correct };
      return photoQuestion(source, reference);
    }
  }
  if (question.type === "true_false") {
    const rows = [...key.matchAll(/(?:^|[;\n])[ \t]*(\d+)\s*[-–—:]\s*([ВН])(?=[\s;(.]|$)/giu)];
    if (rows.length === question.statements.length && rows.every((row, i) => Number(row[1]) === i + 1))
      return { ...question, correct: rows.map((row) => Number(row[2].toUpperCase() === "В")) };
  }
  if (question.type === "fill_blank") {
    const correct = key.split(/\s*;\s*/u).filter(Boolean).map((answer) => answer.replace(/\s+/gu, " "));
    if (correct.length === question.correct.length && correct.length > 1) {
      const options = [...new Set([...question.options, ...correct])];
      return { ...question, correct, options: question.options.length ? options : [] };
    }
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
      .replace(/\n[ \t]*\n(?:домашнее задание|работа|тест)\s*[·—–-][^\n]+\n[ \t]*\d+[ \t]*$/iu, "")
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

export function numberedAnswerKey(key: string, taskCount: number) {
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
  if (anchors.length !== taskCount) return;
  const answers = anchors.map((anchor, i) =>
    key.slice(anchor.index! + anchor[0].length, anchors[i + 1]?.index).trim(),
  );
  if (answers.every(Boolean)) return answers;
}

export function letteredAnswerParts(answer: string) {
  const labels = [...answer.matchAll(/(?:^|[.;\n])[ \t\n•]*([а-яё])[.)][ \t]*/giu)];
  const alphabet = "абвгдежзийклмнопрстуфхцчшщэюя";
  if (labels.length < 2 || labels.some((label, i) => label[1].toLowerCase() !== alphabet[i]))
    return;
  return labels.map((label, i) =>
    answer.slice(label.index + label[0].length, labels[i + 1]?.index).trim(),
  );
}

export function keyedTest(text: string, key: string, pictures: Picture[]) {
  const tasks = numberedTasks(text);
  if (
    !tasks.length ||
    tasks.some((t, i) => t.number !== i + 1) ||
    pictures.some((p) => !p.task || p.task > tasks.length)
  )
    return;
  const answers = numberedAnswerKey(key, tasks.length);
  if (!answers) return;
  const questions: DraftQuestion[] = [];
  const figures: number[][][] = [];
  const sources: number[] = [];
  for (const [i, task] of tasks.entries()) {
    const reference = answers[i];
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
