import { test } from "node:test";
import assert from "node:assert/strict";
import { planArchive, answerFor } from "../dist/learning/archive-plan.js";
import { keyedTest, applyKey } from "../dist/learning/keyed-test.js";
import { AiStudio } from "../dist/learning/ai-studio.js";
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

test("questions on the same unnumbered page only receive their own diagrams", async () => {
  const crops = [
    [1, 10, 80, 400, 200],
    [1, 10, 520, 400, 700],
  ];
  const ai = completion(
    crops.map((box, i) => ({
      type: "numeric",
      target: i,
      tolerance: 0,
      text: "Задача " + (i + 1),
      sourcePage: 1,
      sourceTask: 0,
      figure: [box, box],
    })),
  );
  const result = await ai.importPages(
    ["page"],
    [],
    [{ task: 0, page: 1, box: [0, 50, 520, 790] }],
  );
  assert.deepEqual(
    result.figures,
    crops.map((crop) => [crop]),
  );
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
  const ai = new AiStudio();
  ai.complete = async () => ({
    choices: [
      {
        message: {
          content: JSON.stringify({
            questions: [
              {
                type: "single_choice",
                text: "",
                options: ["x", "y"],
                correct: [3],
              },
            ],
          }),
        },
      },
    ],
  });
  await assert.rejects(ai.importPages([]), /Вопрос 1.*условие/);
});

function completion(questions) {
  const ai = new AiStudio();
  ai.complete = async () => ({
    choices: [{ message: { content: JSON.stringify({ questions }) } }],
  });
  return ai;
}

test("a truncated document is retried in parts with the original page numbers and total usage", async () => {
  const ai = new AiStudio();
  const selections = [];
  ai.complete = async (_name, _schema, _system, input) => {
    selections.push(input.selected);
    const usage = { prompt_tokens: 10, completion_tokens: 20, cost: 0.01 };
    if (!input.selected)
      return { choices: [{ finish_reason: "length", message: { content: "partial JSON" } }], usage };
    const questions = [1, 2].map((page) => ({
      type: "single_choice", sourcePage: page, sourceTask: 0,
      text: "Вопрос " + page, options: ["Да", "Нет"], correct: [0],
      figure: [[page, 10, 10, 100, 100]],
    }));
    return { choices: [{ message: { content: JSON.stringify({ questions }) } }], usage };
  };
  const result = await ai.importPages(["page1", "page2"]);
  assert.deepEqual(selections, [undefined, [1], [2]]);
  assert.deepEqual(result.draft.questions.map((q) => q.text), ["Вопрос 1", "Вопрос 2"]);
  assert.deepEqual(result.figures.map((figures) => figures[0][0]), [1, 2]);
  assert.deepEqual(result.usage, { prompt_tokens: 30, completion_tokens: 60, cost: 0.03 });
});

test("a photo fallback with explicit options and a verified key becomes a choice", async () => {
  const task = { number: 1, text: "Задание 1. Выберите радикал\nА) H₂\nБ) $\\text{CH}\\_3$" };
  const ai = completion([{
    sourceTask: 1, type: "file_answer", text: task.text,
    reference: "Б", rubric: "Проверка", keyAnswer: "Б",
  }]);
  const result = await ai.importPages(["page"], [], [], "1. Б.", [task]);
  const [q] = result.draft.questions;
  assert.equal(q.type, "single_choice");
  assert.deepEqual(q.options, ["H₂", "CH₃"]);
  assert.deepEqual(q.correct, [1]);
  assert.equal(applyKey({ type: "file_answer" }, task.text, "В").type, "file_answer");
});

test("clean chemical indices without changing ordinary math or literal underscores", async () => {
  const ai = completion([{
    type: "single_choice", text: "Сравните $\\text{CH}\\_3$ и $x_3$",
    options: ["$\\mathrm{H}\\_{2}$", "a\\_3"], correct: [0],
  }]);
  const { draft } = await ai.generateTestDraft("source", "");
  assert.equal(draft.questions[0].text, "Сравните CH₃ и $x_3$");
  assert.deepEqual(draft.questions[0].options, ["H₂", "a\\_3"]);
});

test("AI Studio routes course, test and image requests with model-specific tariffs", async (t) => {
  const env = process.env;
  t.mock.property(process, "env", {
    ...env, YANDEX_API_KEY: "mock", YANDEX_FOLDER_ID: "b1g9tvspm0hc4tcs3nal",
    YANDEX_AI_KEY_BUDGET_RUB: "", YANDEX_AI_RUB_PER_USD: "100",
  });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_, init) => {
    requests.push(JSON.parse(init.body));
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ answer: "Ответ", questions: [
        { type: "numeric", text: "2+2", target: 4, tolerance: 0 },
      ] }) } }],
      usage: { prompt_tokens: 1000, completion_tokens: 1000, prompt_tokens_details: { cached_tokens: 200 } },
    });
  });
  const ai = new AiStudio();
  const text = await ai.generateTestDraft("text", "");
  const image = await ai.importPages(["page"]);
  const course = await ai.answerCourse({ question: "Тема курса?" });
  assert.deepEqual(requests.map((r) => r.model), [
    "gpt://b1g9tvspm0hc4tcs3nal/glm-5.4",
    "gpt://b1g9tvspm0hc4tcs3nal/qwen4-35b-a3b",
    "gpt://b1g9tvspm0hc4tcs3nal/aliceai-llm/latest",
  ]);
  assert.equal(course.usage.cost, 1.7 / 100);
  assert.equal(requests[1].reasoning_effort, "none");
  assert.notEqual(requests[0].reasoning_effort, "none");
  assert.equal(text.usage.cost, 1.695 / 100);
  assert.equal(image.usage.cost, 0.385 / 100);
});

test("a numbered PDF key cannot move another task's answer into a question", async () => {
  const task = { number: 1, text: "Задание 1. Назовите вещество" };
  const other = { number: 2, text: "Задание 2. Назовите продукт" };
  const ai = completion([
    { sourceTask: 1, sourcePage: 1, text: task.text, type: "file_answer", keyAnswer: "", reference: "Не найден", figure: [] },
    { sourceTask: 2, sourcePage: 1, text: other.text, type: "file_answer", keyAnswer: "Этан", reference: "Этан", figure: [] },
  ]);
  const result = await ai.importPages(["page"], [], [], "Ответы\n1. \nЭтан\n2. \nПропан", [task, other]);
  assert.deepEqual(result.draft.questions.map((q) => q.reference), ["Этан", "Пропан"]);
});

test("unrecognized, missing and malformed tasks keep original conditions, figures and manual review", async () => {
  const tasks = [1, 2, 3].map((number) => ({
    number,
    text: "Задание " + number + ". Условие",
  }));
  const ai = completion([
    {
      sourceTask: 1,
      type: "unsupported",
      text: "Неизвестное задание",
      sourcePage: 1,
    },
    {
      sourceTask: 3,
      type: "matching",
      text: "Неполная пара",
      sourcePage: 1,
      left: ["x", "y"],
      options: ["A", "B"],
      matches: ["B", "C"],
    },
  ]);
  const result = await ai.importPages(
    ["image"],
    [],
    [{ task: 2, page: 1, box: [10, 10, 200, 200] }],
    "",
    tasks,
  );
  assert.deepEqual(
    result.draft.questions.map((q) => q.type),
    Array(3).fill("file_answer"),
  );
  assert.deepEqual(
    result.draft.questions.map((q) => q.text),
    tasks.map((t) => t.text),
  );
  assert.deepEqual(result.figures, [[], [[1, 10, 10, 200, 200]], []]);
});

test("normalizes source formats, preserves unlabeled questions and rejects crops from answer pages", async () => {
  const ai = completion([
    {
      sourceTask: 1,
      sourcePage: 1,
      type: "short_answer",
      text: "Сколько?",
      keyAnswer: "2,5",
      correct: ["2,5"],
    },
    {
      sourceTask: 2,
      sourcePage: 1,
      type: "short_answer",
      text: "Столица — ___",
      keyAnswer: "Москва",
      correct: ["Москва"],
    },
    {
      sourceTask: 0,
      sourcePage: 1,
      type: "matching",
      text: "Пары",
      keyAnswer: "масса — кг, вес — Н",
      left: ["масса", "вес"],
      options: ["Н", "кг"],
      matches: ["кг", "Н"],
      figure: [
        [1, 10, 10, 500, 500],
        [2, 10, 10, 500, 500],
      ],
    },
  ]);
  const result = await ai.importPages(["image"], ["key"], [], "", [
    { number: 1, text: "Впишите число" },
    { number: 2, text: "Вставьте слово" },
  ]);
  const [numeric, blank, matching] = result.draft.questions;
  assert.equal(numeric.type, "numeric");
  assert.equal(numeric.target, 2.5);
  assert.equal(blank.type, "fill_blank");
  assert.deepEqual(blank.options, []);
  assert.deepEqual(matching.correct, [1, 0]);
  assert.deepEqual(result.figures, [[], [], [[1, 10, 10, 500, 500]]]);
});

test("applies explicit matching keys by original labels even after options are reordered", () => {
  const q = {
    type: "matching",
    text: "Соответствие",
    left: ["Длина", "Время", "Масса"],
    options: ["Килограмм", "Секунда", "Метр"],
    correct: [0, 1, 2],
  };
  const source =
    "А. Длина  Б. Время  В. Масса | 1. Секунда 2. Килограмм 3. Метр";
  assert.deepEqual(
    applyKey(q, source, "А — 3, Б — 1, В — 2").correct,
    [2, 1, 0],
  );
  assert.deepEqual(applyKey(q, source, "А — 3, Б — 1"), q);
  assert.equal(
    applyKey({ type: "numeric", target: 52 }, "", "Ответ: 25,2").target,
    25.2,
  );
});

test("selected key overrides wrong model choices and missing evidence becomes manual", async () => {
  const ai = completion([
    {
      sourceTask: 1,
      type: "single_choice",
      text: "Выберите",
      options: ["IV", "I"],
      correct: [1],
      keyAnswer: "А",
    },
    {
      sourceTask: 2,
      type: "numeric",
      text: "Число",
      target: 13,
      tolerance: 0,
      keyAnswer: "13",
    },
  ]);
  const result = await ai.importPages(["image"], [], [], "Задание 1. Б", [
    { number: 1, text: "Выберите\nА) I\nБ) IV" },
    { number: 2, text: "Число" },
  ]);
  assert.deepEqual(result.draft.questions[0].correct, [0]);
  assert.equal(result.draft.questions[1].type, "file_answer");
});
test("a key can specify several choices even if the model selected only one", () => {
  const q = {
    type: "single_choice",
    options: ["H", "O", "N"],
    correct: [2],
    text: "Выберите",
  };
  const fixed = applyKey(q, "1) O\n2) N\n3) H", "Ответ: 1, 3");
  assert.equal(fixed.type, "multiple_choice");
  assert.deepEqual(fixed.correct, [1, 0]);
});

test("numbered keys override a different answer even if present elsewhere in the file", async () => {
  const ai = completion(
    [1, 2].map((sourceTask) => ({
      sourceTask,
      type: "single_choice",
      text: "Выберите",
      options: ["соль", "вода"],
      correct: [0],
      keyAnswer: "А",
    })),
  );
  const result = await ai.importPages(["image"], [], [], "Ответы\n1. Б\n2. А", [
    { number: 1, text: "Вопрос 1\nА) соль\nБ) вода" },
    { number: 2, text: "Вопрос 2\nА) соль\nБ) вода" },
  ]);
  assert.deepEqual(
    result.draft.questions.map((q) => q.correct),
    [[1], [0]],
  );
});
