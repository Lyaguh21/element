import test from "node:test";
import assert from "node:assert/strict";
import { isHomeworkDocument } from "../src/pages/materials/model/homework-file.ts";
test("only lesson homework documents offer homework creation", () => {
  for (const file of [
    "1. Домашнее задание - Алканы.pdf",
    "ДЗ.docx",
    "homework.DOC",
  ])
    assert.equal(isHomeworkDocument(file), true);
  for (const file of [
    "1. Ответы - Алканы.pdf",
    "ДЗ/Презентация.pdf",
    "Ответы к ДЗ.docx",
    "ДЗ.png",
    "КР.pdf",
    "Презентация - Домашнее задание.pdf",
    "Материалы.doc",
    "Тест.pdf",
    "Задания - Практика.pdf",
  ])
    assert.equal(isHomeworkDocument(file), false);
});
