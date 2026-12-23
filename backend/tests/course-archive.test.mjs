import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zip } from "./zip-helper.mjs";
import { indexCourseArchive, maxCourseBytes, readCourseArchive } from "../src/learning/course-archive.ts";

test("the disk-backed ZIP index handles the full limit without buffering the archive", async () => {
  const directory = await mkdtemp(join(tmpdir(), "element-course-test-"));
  const file = join(directory, "course.zip");
  const path = "Раздел/Тема/Урок/Материал.md";
  try {
    const archive = zip([[path, "Материал"]]);
    const footer = archive.subarray(-22);
    const centralOffset = footer.readUInt32LE(16);
    const directoryAndFooter = archive.subarray(centralOffset);
    const handle = await open(file, "wx");
    try {
      const finalCentralOffset = maxCourseBytes - directoryAndFooter.length;
      footer.writeUInt32LE(finalCentralOffset, 16);
      await handle.write(archive.subarray(0, centralOffset), 0, centralOffset, 0);
      await handle.write(directoryAndFooter, 0, directoryAndFooter.length, finalCentralOffset);
      const index = await indexCourseArchive(file, true);
      assert.equal((await index.files.get(path)()).toString(), "Материал");
      await handle.truncate(maxCourseBytes + 1);
      await assert.rejects(indexCourseArchive(file), /до 2 ГБ/);
    } finally {
      await handle.close();
    }
  } finally {
    await rm(file, { force: true });
    await rm(directory, { force: true, recursive: true });
  }
});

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
