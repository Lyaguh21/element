import assert from "node:assert/strict";
import test from "node:test";
import {
  lessonDone,
  validateTestDraft,
  validateCourseBundle,
} from "../src/learning/import-contracts.ts";

test("test import checks correct-option indices and distinct answers", () => {
  const valid = {
    questions: [
      {
        type: "single_choice",
        text: "Сколько?",
        options: ["Один", "Два"],
        correct: [1],
      },
    ],
  };
  assert.deepEqual(validateTestDraft(valid), { value: valid, issues: [] });
  assert.equal(
    validateTestDraft({ questions: [{ ...valid.questions[0], correct: [2] }] })
      .issues[0].path,
    "questions[0].correct",
  );
  assert.equal(
    validateTestDraft({
      questions: [{ ...valid.questions[0], correct: [1, 1] }],
    }).issues.length,
    1,
  );
});

test("course bundles reject traversal and PDF paths absent from the archive", () => {
  const make = (path) => ({
    schemaVersion: 1,
    title: "Химия",
    subject: "chemistry",
    sections: [
      {
        title: "Раздел",
        children: [
          {
            type: "lesson",
            title: "Урок",
            materials: [{ type: "file", title: "Слайды", path }],
          },
        ],
      },
    ],
    unclassified: [],
  });
  assert.equal(
    validateCourseBundle(
      make("Раздел/Урок/слайды.pdf"),
      new Set(["Раздел/Урок/слайды.pdf"]),
    ).issues.length,
    0,
  );
  assert.equal(
    validateCourseBundle(make("Раздел/../private.pdf")).issues.length,
    1,
  );
  assert.equal(
    validateCourseBundle(make("Раздел/Урок/слайды.pdf"), new Set()).issues
      .length,
    1,
  );
});

test("manual questions accept just the prompt and retain previously saved criteria", () => {
  const photo = { type: "file_answer", text: "Приложите решение" };
  const long = {
    type: "long_answer",
    text: "Объясните ответ",
    reference: "Ответ",
    rubric: "Критерий",
  };
  const { value } = validateTestDraft({ questions: [photo, long] });
  assert.equal(value.questions[0].reference, "");
  assert.equal(value.questions[1].rubric, "Критерий");
});

test("lesson completion requires every visible assignment, or a manual mark without tasks", () => {
  const submitted = new Set(["a"]);
  assert.equal(lessonDone("l", ["a", "b"], ["l"], submitted), false);
  assert.equal(lessonDone("l", ["a"], [], submitted), true);
  assert.equal(lessonDone("l", [], [], submitted), false);
  assert.equal(lessonDone("l", [], ["l"], submitted), true);
});
