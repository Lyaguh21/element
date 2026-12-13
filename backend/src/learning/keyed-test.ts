import type { Picture } from "./bucket.js";
import { validateTestDraft, type DraftQuestion } from "./import-contracts.js";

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
      questions.push(...split);
      figures.push(...split.map(() => []));
    } else {
      questions.push({
        type: "long_answer",
        text: task.text,
        reference,
        rubric:
          "Сверьте каждый пункт с эталоном из файла ответов. Учитывайте равнозначные формулировки.",
      });
      figures.push(boxes);
    }
  }
  const draft = validateTestDraft({ questions }).value;
  if (draft) return { draft, figures };
}
