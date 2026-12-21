import type { DraftQuestion } from "../learning/import-contracts.ts";

export type Answer = number[] | string[] | string | null;

export function readAnswers(
  questions: DraftQuestion[],
  input: unknown,
): Answer[] | null {
  if (!Array.isArray(input) || input.length !== questions.length) return null;
  const answers: Answer[] = [];
  for (const [index, question] of questions.entries()) {
    const answer: unknown = input[index];
    if (answer === null) answers.push(null);
    else if (question.type === "file_answer") return null;
    else if (question.type === "fill_blank" || question.type === "table") {
      const bank = question.type === "fill_blank" ? question.options : [];
      if (
        !Array.isArray(answer) ||
        answer.length !== question.correct.length ||
        !answer.every(
          (s) =>
            typeof s === "string" &&
            s.length <= 800 &&
            (!s || !bank.length || bank.includes(s)),
        )
      )
        return null;
      answers.push(answer);
    } else if (question.type === "true_false") {
      if (
        !Array.isArray(answer) ||
        answer.length !== question.statements.length ||
        !answer.every((n) => n === 0 || n === 1 || n === -1)
      )
        return null;
      answers.push(answer);
    } else if (
      question.type === "short_answer" ||
      question.type === "long_answer" ||
      question.type === "numeric"
    ) {
      const limit =
        question.type === "long_answer"
          ? 12_000
          : question.type === "numeric"
            ? 120
            : 800;
      if (typeof answer !== "string" || answer.length > limit) return null;
      answers.push(answer);
    } else {
      const ordered =
        question.type === "matching" || question.type === "sequence";
      const limit =
        question.type === "single_choice"
          ? 1
          : question.type === "matching"
            ? question.left.length
            : question.options.length;
      if (
        !Array.isArray(answer) ||
        answer.length > limit ||
        !answer.every(
          (key) =>
            Number.isInteger(key) &&
            key >= (ordered ? -1 : 0) &&
            key < question.options.length,
        )
      )
        return null;
      const chosen = answer.filter((key) => key >= 0);
      if (
        question.type !== "matching" &&
        new Set(chosen).size !== chosen.length
      )
        return null;
      answers.push(answer as number[]);
    }
  }
  return answers;
}

function normalized(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("ru")
    .replaceAll("ё", "е")
    .replace(/\s+/gu, "")
    .replace(/(\d),(?=\d)/g, "$1.");
}

export const maximumScore = (questions: DraftQuestion[]) =>
  questions.reduce((total, question) => total + (question.maxScore ?? 1), 0);

export function gradeWork(questions: DraftQuestion[], answers: Answer[]) {
  const points = questions.map((question, index) => {
    const answer = answers[index];
    const maximum = question.maxScore ?? 1;
    if (question.type === "short_answer") {
      return (
        Number(
          typeof answer === "string" &&
            !!normalized(answer) &&
            question.correct.some(
              (key) => normalized(key) === normalized(answer),
            ),
        ) * maximum
      );
    }
    if (question.type === "long_answer" || question.type === "file_answer")
      return null;
    if (question.type === "numeric") {
      const value = typeof answer === "string" ? normalized(answer) : "";
      if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/u.test(value))
        return 0;
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) return 0;
      if (!question.tolerance)
        return Number(parsed === question.target) * maximum;
      const rounding =
        Number.EPSILON *
        Math.max(
          Math.abs(parsed),
          Math.abs(question.target),
          question.tolerance,
        );
      return (
        Number(
          Math.abs(parsed - question.target) <= question.tolerance + rounding,
        ) * maximum
      );
    }
    if (!Array.isArray(answer)) return 0;
    const ordered =
      question.type !== "single_choice" && question.type !== "multiple_choice";
    const hits = question.correct.filter((key, position) => {
      if (typeof key === "string") {
        const value = answer[position];
        return (
          typeof value === "string" &&
          !!normalized(value) &&
          (question.type === "fill_blank"
            ? (question.acceptedAnswers?.[position] ?? [key])
            : [key]
          ).some((candidate) => normalized(value) === normalized(candidate))
        );
      }
      return ordered
        ? answer[position] === key
        : answer.some((value) => value === key);
    }).length;
    const misses = question.correct.length - hits;
    const errors = ordered ? misses : misses + answer.length - hits;
    if (question.scoring === "per_item") return Math.min(maximum, hits);
    if (!errors) return maximum;
    return question.scoring === "ege_1err" && errors === 1 ? maximum - 1 : 0;
  });
  return {
    score: points.reduce<number>((sum, points) => sum + (points ?? 0), 0),
    maximum: maximumScore(questions),
    points,
  };
}
