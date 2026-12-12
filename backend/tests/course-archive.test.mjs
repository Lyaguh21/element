import assert from "node:assert/strict";
import test from "node:test";
import { zip } from "./zip-helper.mjs";
import { readCourseArchive } from "../src/learning/course-archive.ts";

test("course ZIP preserves source bytes and validates manifest references", async () => {
  const path = "Органика/Спирты/Этанол/Конспект.md";
  const manifest = {
    schemaVersion: 1,
    title: "Химия",
    subject: "chemistry",
    unclassified: [],
    sections: [
      {
        title: "Органика",
        children: [
          {
            type: "lesson",
            title: "Этанол",
            materials: [{ type: "file", title: "Конспект", path }],
          },
        ],
      },
    ],
  };
  const result = await readCourseArchive(
    zip([
      ["course.json", JSON.stringify(manifest)],
      [path, "Исходный конспект"],
    ]),
  );
  assert.equal(result.files.get(path).toString(), "Исходный конспект");
  assert.equal(result.manifest.sections[0].children[0].title, "Этанол");
  await assert.rejects(
    readCourseArchive(zip([["course.json", JSON.stringify(manifest)]])),
    /отсутствует/,
  );
});

test("archive rejects traversal, repeated names and symlinks", async () => {
  for (const entries of [
    [["../escape.txt", "bad"]],
    [
      ["Органика/Этанол/конспект.txt", "1"],
      ["Органика/Этанол/конспект.txt", "2"],
    ],
    [["Органика/Этанол/link.txt", "target", (0xa1ff << 16) >>> 0]],
  ])
    await assert.rejects(
      readCourseArchive(zip(entries)),
      /путь|повторяется|ссылк/i,
    );
});

test("ZIP without a manifest infers sections, topics, lessons and editable markdown", async () => {
  const result = await readCourseArchive(
    zip([
      ["Органика/Спирты/Этанол/Заметки.md", "# Этанол"],
      ["прочее.txt", "Отложено"],
    ]),
  );
  const section = result.manifest.sections[0];
  assert.equal(section.title, "Органика");
  assert.equal(section.children[0].title, "Спирты");
  assert.equal(
    section.children[0].children[0].materials[0].markdown,
    "# Этанол",
  );
  assert.equal(result.manifest.unclassified[0].path, "прочее.txt");
});
