import test from "node:test";
import assert from "node:assert/strict";
import {
  taskTitle,
  workTitle,
  resumeLesson,
  rememberLesson,
} from "../src/entities/work/model/student-course.ts";
test("work titles use lesson names and strip imported file prefixes", () => {
  assert.equal(
    taskTitle("ДЗ · 2. Домашнее задание - Алканы", "Домашнее задание"),
    "Домашнее задание · Алканы",
  );
  assert.equal(
    workTitle(
      { homeworkId: "a", title: "file" },
      {
        courses: [{ lessons: [{ title: "3. Алкены", tasks: [{ id: "a" }] }] }],
      },
    ),
    "Домашнее задание · Алкены",
  );
  assert.equal(
    workTitle({ purpose: "INITIAL", title: "Пробник · Химия" }),
    "Пробник · Химия",
  );
});
test("resume is scoped to the learner and advances after completion", (t) => {
  const cache = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { setItem: cache.set.bind(cache), getItem: cache.get.bind(cache) },
  });
  t.after(() => delete globalThis.localStorage);
  const course = { id: "c", lessons: [{ id: "1" }, { id: "2" }, { id: "3" }] };
  rememberLesson("c", "u", "2");
  assert.equal(resumeLesson(course, "u").id, "2");
  assert.equal(resumeLesson(course, "other").id, "1");
  course.lessons[1].done = true;
  assert.equal(resumeLesson(course, "u").id, "3");
});

test("preserve descriptive lesson names", () => {
  assert.equal(
    taskTitle("Практика углеводороды", "Домашнее задание"),
    "Домашнее задание · Практика углеводороды",
  );
});

test("tutor and correction titles use the lesson topic", () => {
  assert.equal(
    workTitle({
      homeworkId: "a",
      topic: "Практика углеводороды",
      purpose: "INITIAL",
      title: "Практика · Задания - Практика по углеводородам (1)",
    }),
    "Домашнее задание · Практика углеводороды",
  );
  assert.equal(
    workTitle({
      topic: "2. Алканы",
      purpose: "CORRECTION",
      title: "ДЗ · Алканы",
    }),
    "РНО · Алканы",
  );
});
