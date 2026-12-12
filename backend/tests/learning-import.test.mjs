import assert from "node:assert/strict";
import test from "node:test";
import {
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
