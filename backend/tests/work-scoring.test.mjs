import assert from "node:assert/strict";
import test from "node:test";
import { gradeWork, readAnswers } from "../src/work/work-scoring.ts";

const questions = [
  { type: "single_choice", text: "Язык", options: ["А", "Б"], correct: [1] },
  {
    type: "multiple_choice",
    text: "Выберите",
    options: ["А", "Б", "В"],
    correct: [0, 2],
  },
  { type: "short_answer", text: "Имя", correct: ["Артём"] },
];

test("scores choice indices order-independently and normalizes short answers", () => {
  assert.deepEqual(gradeWork(questions, [[1], [2, 0], "  АРТЕМ "]), {
    score: 3,
    maximum: 3,
    points: [1, 1, 1],
  });
  assert.deepEqual(gradeWork(questions, [null, [0], ""]), {
    score: 0,
    maximum: 3,
    points: [0, 0, 0],
  });
});

test("validates answers against the issued question snapshot", () => {
  assert.equal(readAnswers(questions, [[2], [0, 2], "Артём"]), null);
  assert.equal(readAnswers(questions, [[1], [2, 2], "Артём"]), null);
  assert.deepEqual(readAnswers(questions, [[1], [], null]), [[1], [], null]);
});

test("checks ordered and numeric answers and leaves extended responses for review", () => {
  const extended = [
    { type: "numeric", text: "Число", target: 0.3, tolerance: 0.1 },
    { type: "sequence", text: "Порядок", options: ["А", "Б"], correct: [1, 0] },
    {
      type: "matching",
      text: "Соответствие",
      left: ["1", "2"],
      options: ["А", "Б"],
      correct: [0, 1],
    },
    {
      type: "long_answer",
      text: "Доказательство",
      reference: "Пример",
      rubric: "Критерии",
    },
  ];
  const answers = readAnswers(extended, ["0,4", [1, 0], [-1, 1], "Ответ"]);
  assert.deepEqual(gradeWork(extended, answers), {
    score: 2,
    maximum: 4,
    points: [1, 1, 0, null],
  });
  assert.equal(readAnswers(extended, ["0.4", [1, 1], [0, 1], "Ответ"]), null);
  assert.deepEqual(
    gradeWork(extended, ["1e900", [0, 1], [0, 1], null]).points,
    [0, 0, 1, null],
  );
});

test("awards weighted exact and partial points without changing legacy defaults", () => {
  const supported = [
    { ...questions[0], maxScore: 2 },
    { ...questions[1], maxScore: 3, scoring: "ege_1err" },
    {
      type: "sequence",
      text: "Порядок",
      options: ["А", "Б", "В"],
      correct: [1, 0, 2],
      maxScore: 3,
      scoring: "per_item",
    },
  ];
  assert.deepEqual(gradeWork(supported, [[1], [0], [1, 2, 0]]), {
    score: 5,
    maximum: 8,
    points: [2, 2, 1],
  });
  assert.deepEqual(gradeWork(supported, [[1], [1], [1, 0, 2]]), {
    score: 5,
    maximum: 8,
    points: [2, 0, 3],
  });
});
