import { test } from "node:test";
import assert from "node:assert/strict";
import { planArchive, answerFor } from "../dist/learning/archive-plan.js";
import { keyedTest } from "../dist/learning/keyed-test.js";
import { OpenRouter } from "../dist/learning/openrouter.js";
import { zip } from "./zip-helper.mjs";

test("presentation is a material and an answer file stays hidden", async () => {
  const prefix = "10 класс/Органика/Алканы/";
  const archive = zip(
    [
      "Презентация - Практика алкены и алканы.pdf",
      "2. Домашнее задание - Алканы.pdf",
      "2. Ответы - Алканы.pdf",
    ].map((name) => [prefix + name, "sample"]),
  );
  const plan = await planArchive(archive);
  assert.equal(plan.assignments.length, 1);
  assert.equal(plan.entries[0].kind, "Материал");
  const {
    assignments: [a],
  } = await planArchive(
    archive,
    plan.entries.map((e) =>
      e.kind === "Ответы" ? { ...e, kind: "Материал" } : e,
    ),
  );
  assert.equal(a.keys.length, 1);
  assert.equal(
    a.lesson.materials.find((m) => m.path === a.keys[0]).hidden,
    true,
  );
  assert.equal(answerFor(a.path, a.keys, [a.path]), a.keys[0]);
});

test("do not guess when a key could apply to two tests", () => {
  const works = ["ДЗ 1.pdf", "ДЗ 2.pdf"];
  assert.equal(
    answerFor(works[1], ["Ответы 1.pdf", "Ответы 2.pdf"], works),
    "Ответы 2.pdf",
  );
  assert.throws(() => answerFor(works[0], ["Ответы.pdf"], works), /Неясно/);
});

test("parse options by letter and preserve nested answers and associated images", () => {
  const text =
    "Задание 1. Выбор\n1) Какой?\nА) первый\nБ) второй\n2) Выберите\nА) x\nБ) y\nВ) z\nЗадание 2\nСхема\nЗадание 3\nЗадача";
  const key =
    "2. Ответы - Алканы\n1. 1) Б; 2) А, В\n2. \n1. шаг\n2. шаг\n3. вывод";
  const result = keyedTest(text, key, [
    { task: 2, page: 1, box: [10, 20, 300, 400] },
  ]);
  assert.deepEqual(
    result.draft.questions.map((q) => q.correct ?? q.reference),
    [[1], [0, 2], "1. шаг\n2. шаг", "вывод"],
  );
  assert.deepEqual(result.figures, [[], [], [[1, 10, 20, 300, 400]], []]);
  assert.equal(keyedTest(text, "1. Неполный ключ", []), undefined);
});

test("validation reports one-based question number and reason", async () => {
  const ai = new OpenRouter();
  ai.complete = async () => ({
    choices: [
      {
        message: {
          content: JSON.stringify({
            questions: [
              {
                type: "single_choice",
                text: "?",
                options: ["x", "y"],
                correct: [3],
              },
            ],
          }),
        },
      },
    ],
  });
  await assert.rejects(ai.importPages([]), /Вопрос 1.*индексы/);
});

test("numbered work without keys requests all answers and refuses incomplete results", async () => {
  const ai = new OpenRouter();
  const tasks = [{ number: 1, text: "Задание 1. Вопрос" }];
  ai.complete = async () => ({
    choices: [{ message: { content: '{"1":"Эталон"}' } }],
  });
  assert.equal(
    (await ai.solveNumbered(tasks, [])).keyText,
    "Задание 1. Эталон",
  );
  ai.complete = async () => ({ choices: [{ message: { content: "{}" } }] });
  await assert.rejects(ai.solveNumbered(tasks, []), /№ 1/);
});
