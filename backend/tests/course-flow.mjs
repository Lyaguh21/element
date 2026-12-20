// Run against a local, seeded database and disposable local S3 after building the backend.
import "dotenv/config";
import assert from "node:assert/strict";
import { zip } from "./zip-helper.mjs";
import { LearningController } from "../dist/learning/learning.controller.js";
import { Database } from "../dist/database.js";
import { CoursesController } from "../dist/learning/courses.controller.js";
import { setTimeout as delay } from "node:timers/promises";
import { CoursesService } from "../dist/learning/courses.service.js";
import { CourseSharingController } from "../dist/learning/course-sharing.controller.js";
import { CourseTestsController } from "../dist/learning/course-tests.controller.js";
import { WorkService } from "../dist/work/work.service.js";
import { WorkFilesController } from "../dist/work/work-files.controller.js";
import { OpenRouter } from "../dist/learning/openrouter.js";
import { readObject, renderDocument } from "../dist/learning/bucket.js";

assert(
  !process.env.S3_ENDPOINT &&
    ["localhost", "127.0.0.1"].includes(
      new URL(process.env.DATABASE_URL).hostname,
    ),
);
const ns = "http://schemas.openxmlformats.org/";
const rel = ns + "officeDocument/2006/relationships/";
const links = (lines) =>
  '<Relationships xmlns="' +
  ns +
  'package/2006/relationships">' +
  lines
    .map(
      ([type, target], i) =>
        '<Relationship Id="rId' +
        (i + 1) +
        '" Type="' +
        rel +
        type +
        '" Target="' +
        target +
        '"/>',
    )
    .join("") +
  "</Relationships>";
const types = (entries) =>
  '<Types xmlns="' +
  ns +
  'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  entries
    .map(
      ([path, type]) =>
        '<Override PartName="/' +
        path +
        '" ContentType="application/vnd.openxmlformats-officedocument.' +
        type +
        '+xml"/>',
    )
    .join("") +
  "</Types>";
const docx = zip([
  [
    "[Content_Types].xml",
    types([["word/document.xml", "wordprocessingml.document.main"]]),
  ],
  ["_rels/.rels", links([["officeDocument", "word/document.xml"]])],
  [
    "word/document.xml",
    '<w:document xmlns:w="' +
      ns +
      'wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Text</w:t></w:r></w:p></w:body></w:document>',
  ],
]);
const db = new Database();
const rollback = new Error("rollback");
try {
  await db.$transaction(
    async (tx) => {
      const local = new Proxy(tx, {
        get: (obj, prop) =>
          prop === "$transaction" ? (callback) => callback(tx) : obj[prop],
      });
      const { id: student, cabinetId } =
        await tx.studentProfile.findFirstOrThrow({
          where: { archived: false },
        });
      const auth = {
        tutorCabinet: () => cabinetId,
        authenticate: () => ({ role: "STUDENT", id: student, cabinetId }),
      };
      const courses = new CoursesService(local);
      const sharing = new CourseSharingController(auth, local);
      const tests = new CourseTestsController(auth, local);
      const req = { headers: {} };
      const meta = { title: "Smoke", subject: "Test", direction: "Test" };
      const { id } = await courses.create(cabinetId, meta);
      const normalized = await courses.previewArchive(
        cabinetId,
        id,
        zip([["A/Lesson/file.txt", "x"]]),
      );
      assert.equal(normalized.entries[0].route, "A/Общее/Lesson");
      const path = "Section/Topic/Lesson/notes.txt";
      const imported = await courses.importArchive(
        cabinetId,
        id,
        1,
        zip([[path, "content"]]),
      );
      const mock = await tests.create(req, id, { title: "Mock" });
      const created = await courses.createHomework(
        cabinetId,
        id,
        imported.version,
        [0, 0, 0],
      );
      const test = await tests.get(req, id, created.homeworkId);
      assert.equal(test.isHomework, true);
      assert.deepEqual(
        (await tests.list(req, id)).map((item) => item.id),
        [mock.id],
      );
      const another = await courses.createHomework(
        cabinetId,
        id,
        created.updated.version,
        [0, 0, 0],
      );
      assert.notEqual(another.homeworkId, test.id);
      assert.deepEqual(
        another.updated.outline.sections[0].children[0].children[0].homeworkIds,
        [test.id, another.homeworkId],
      );
      await assert.rejects(
        tests.update(req, id, test.id, {
          ...test,
          durationMinutes: 181,
          questions: [{ type: "short_answer", text: "2+2", correct: ["4"] }],
        }),
      );
      await tests.update(req, id, test.id, {
        ...test,
        durationMinutes: 0,
        questions: [{ type: "short_answer", text: "2+2", correct: ["4"] }],
      });
      const outline = another.updated.outline;
      const section = outline.sections[0];
      const sectionPath =
        section.children[0].children[0].materials[0].sourcePath;

      section.title = "Renamed";
      outline.sections.push({
        title: "Second",
        children: section.children.splice(0),
      });
      const changed = await courses.update(
        cabinetId,
        id,
        another.updated.version,
        meta,
        outline,
      );
      const ai = new LearningController(
        auth,
        {
          course: tx.course,
          courseAsset: tx.courseAsset,
          cabinet: { findUnique: () => ({ plan: "PRO" }) },
          $transaction: local.$transaction,
          aiUsage: tx.aiUsage,
        },
        {
          answerCourse: async (payload) => ({
            answer: payload.sources.join(""),
          }),
          generateTestDraft: async (source) => ({
            draft: { questions: JSON.parse(source).current.questions },
          }),
        },
      );
      await tx.cabinet.update({
        where: { id: cabinetId },
        data: { aiLimit: null },
      });
      const input = {
        version: changed.version,
        history: "",
        question: "find",
        sources: ["1.0", "1.0.0.0"],
      };
      assert.equal(
        (await ai.chat(req, id, input)).answer,
        "notes.txt\ncontent",
      );
      const current = [{ type: "short_answer", text: "2+2", correct: ["4"] }];
      assert.deepEqual(
        (await ai.chat(req, id, { ...input, mode: "test", current })).questions,
        current,
      );
      await assert.rejects(ai.chat(req, id, { ...input, sources: ["2"] }));
      await tx.cabinet.update({
        where: { id: cabinetId },
        data: { aiLimit: 0 },
      });
      await assert.rejects(
        ai.chat(req, id, input),
        (error) => error.status === 429,
      );
      await assert.rejects(sharing.detail(req, id));
      const enrolled = await sharing.enroll(req, id, {
        version: changed.version,
        studentIds: [student],
      });
      const lesson = outline.sections[1].children[0].children[0];
      await sharing.activity(req, id, lesson.lessonId, { complete: true });
      assert.equal((await sharing.progress(req, id))[0].done, 1);
      lesson.materials[0].hidden = true;
      const hidden = await courses.update(
        cabinetId,
        id,
        enrolled.version,
        meta,
        outline,
      );
      await assert.rejects(sharing.download(req, id, sectionPath, "info"));
      assert.equal(
        (await sharing.detail(req, id)).outline.sections[1].children[0]
          .children[0].materials.length,
        0,
      );
      lesson.materials[0].hidden = false;
      await courses.update(cabinetId, id, hidden.version, meta, outline);
      assert.equal(
        (await sharing.detail(req, id)).outline.sections[1].children[0].title,
        "Topic",
      );
      assert.deepEqual(await sharing.download(req, id, sectionPath, "info"), {
        text: "content",
      });
      const work = await sharing.homework(req, id, test.id);
      const delivery = await tx.workDelivery.findUniqueOrThrow({
        where: { id: work.id },
        include: { assignment: true },
      });
      assert.equal(delivery.assignment.durationMinutes, null);
      assert.deepEqual(await sharing.homework(req, id, test.id), work);
      await assert.rejects(sharing.homework(req, id, crypto.randomUUID()));
      await tx.cabinet.update({
        where: { id: cabinetId },
        data: { plan: "PRO", aiLimit: null },
      });
      const importer = new CoursesService(local, {
        planCourse: async (entries, samples) => {
          assert.equal(samples.length, 1);
          return { items: entries };
        },
        importPages: async (pages) => {
          assert.equal(pages.length, 1);
          return {
            draft: { questions: structuredClone(current) },
            figures: [
              [
                [1, 0, 0, 500, 500],
                [1, 500, 500, 1000, 1000],
              ],
            ],
          };
        },
      });
      const source = zip([
        ["Section/Topic/One/ДЗ.docx", docx],
        [
          "Section/Topic/One/Задания - Практика по углеводородам (1).json",
          JSON.stringify({ questions: current }),
        ],
        [
          "Section/Topic/Sub/Two/КР.json",
          JSON.stringify({ questions: current }),
        ],
        ["Section/Topic/Sub/Two/Тест.json", "{}"],
        ["Section/Topic/Sub/Two/Ответы.pdf", "keys"],
      ]);
      const preview = await importer.previewArchive(cabinetId, id, source);
      assert.equal(preview.homeworkCount, 4);
      assert.equal(preview.documents.length, 1);
      const version = (await courses.get(cabinetId, id)).version;
      await assert.rejects(
        importer.importArchive(
          cabinetId,
          id,
          version,
          source,
          preview.entries.map((e) => ({ ...e, route: "A/B" })),
        ),
      );
      const controller = new CoursesController(auth, importer);
      const staged = await controller.preview(req, id, source);
      assert.deepEqual(
        await controller.suggest(req, id, staged.token, true),
        preview.entries,
      );
      await controller.start(req, id, staged.token, version, preview.entries);
      let status = await controller.status(req, id);
      for (let i = 0; !status.finished && i < 150; i++) {
        await delay(100);
        status = await controller.status(req, id);
      }
      assert(status.finished);
      assert.equal(status.error, undefined);
      assert.equal(status.done, status.total);
      const merged = { ...(await importer.get(cabinetId, id)), ...status };
      const [one, sub] = merged.outline.sections.at(-1).children[0].children;
      const two = sub.children[0];
      assert.equal(merged.warnings.length, 1);
      assert.equal(merged.createdTests, 3);
      assert.equal(one.homeworkIds.length, 2);
      assert(two.materials.every((f) => f.hidden));
      const question = (await tests.get(req, id, one.homeworkIds[0]))
        .questions[0];
      assert(question.imageId && question.extraImages.length === 1);
      assert.deepEqual(
        (await tests.get(req, id, two.homeworkIds[0])).questions,
        current,
      );
      assert.deepEqual(
        (await tests.list(req, id)).map((t) => t.id),
        [mock.id],
      );
      assert.equal(
        (await sharing.detail(req, id)).outline.sections.at(-1).children[0]
          .children[0].materials.length,
        0,
      );
      const lessonView = (await sharing.detail(req, id)).outline.sections.at(-1)
        .children[0].children[0];
      assert.equal(lessonView.works.length, 2);
      const first = await sharing.homework(req, id, one.homeworkIds[0]);
      const second = await sharing.homework(req, id, one.homeworkIds[1]);
      assert.notEqual(first.id, second.id);
      const retried = await importer.createHomework(
        cabinetId,
        id,
        merged.version,
        [merged.outline.sections.length - 1, 0, 0],
        one.materials[0].path,
      );
      assert.equal(
        (await tests.get(req, id, retried.homeworkId)).questions.length,
        1,
      );
      await checkLessonTest({
        local,
        auth,
        cabinetId,
        id,
        docx,
        meta,
        sharing,
        req,
      });
      throw rollback;
    },
    { timeout: 60000 },
  );
} catch (error) {
  if (error !== rollback) throw error;
} finally {
  await db.$disconnect();
}
assert.equal((await renderDocument(docx, "docx")).length, 1);
const slides = [1, 2];
const pptx = zip([
  [
    "[Content_Types].xml",
    types([
      ["ppt/presentation.xml", "presentationml.presentation.main"],
      ...slides.map((i) => [
        "ppt/slides/slide" + i + ".xml",
        "presentationml.slide",
      ]),
    ]),
  ],
  ["_rels/.rels", links([["officeDocument", "ppt/presentation.xml"]])],
  [
    "ppt/_rels/presentation.xml.rels",
    links(slides.map((i) => ["slide", "slides/slide" + i + ".xml"])),
  ],
  [
    "ppt/presentation.xml",
    '<p:presentation xmlns:p="' +
      ns +
      'presentationml/2006/main" xmlns:r="' +
      rel.slice(0, -1) +
      '"><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>',
  ],
  ...slides.map((i) => [
    "ppt/slides/slide" + i + ".xml",
    '<p:sld xmlns:p="' +
      ns +
      'presentationml/2006/main"><p:cSld><p:spTree/></p:cSld></p:sld>',
  ]),
]);
assert.equal((await renderDocument(pptx, "pptx")).length, 2);
const pages = await renderDocument(
  Buffer.from(String.raw`{\rtf1 Hello\page World}`),
  "doc",
);
assert.equal(pages.length, 2);
const crop = await fetch("http://127.0.0.1:9071/crop/0/0/500/500", {
  method: "POST",
  body: Buffer.from(pages[0], "base64"),
});
assert.equal(crop.status, 200);
console.log("Course flow, two pages and crop OK");

async function checkLessonTest({
  local,
  auth,
  cabinetId,
  id,
  docx,
  meta,
  sharing,
  req,
}) {
  // Single-file upload from the lesson, including a nonstandard key filename.
  // Replay only the network response. The renderer, importer, storage,
  // teacher/student controllers and grading all run against local services.
  const router = new OpenRouter();
  router.complete = async (name, _, __, payload) => {
    assert.equal(name, "element_document");
    assert.equal(payload.keyText, "Проверочный ключ");
    const questions = [
      {
        type: "single_choice",
        text: "Простое число",
        options: ["4", "5"],
        correct: [1],
      },
      {
        type: "multiple_choice",
        text: "Чётные",
        options: ["2", "3", "4"],
        correct: [0, 2],
      },
      {
        type: "matching",
        text: "Величины",
        left: ["Время", "Масса"],
        options: ["кг", "с"],
        matches: ["с", "кг"],
      },
      {
        type: "sequence",
        text: "По возрастанию",
        options: ["2", "1"],
        correct: [1, 0],
      },
      { type: "numeric", text: "2+2", target: 4, tolerance: 0 },
      {
        type: "fill_blank",
        text: "___ стороны",
        options: ["три", "пять"],
        correct: ["три"],
      },
      {
        type: "fill_blank",
        text: "Столица России — ___",
        options: [],
        correct: ["Москва"],
      },
      { type: "short_answer", text: "Результат сложения", correct: ["сумма"] },
      {
        type: "true_false",
        text: "Верные неравенства",
        statements: ["2<3", "4<3"],
        correct: [1, 0],
      },
      {
        type: "table",
        text: "Квадраты",
        headers: ["Число", "Квадрат"],
        rows: [
          ["3", ""],
          ["4", ""],
        ],
        correct: ["9", "16"],
      },
      {
        type: "file_answer",
        text: "Приложите решение",
        reference: "Решение",
        rubric: "Ход решения",
        figure: [[1, 0, 0, 500, 500]],
      },
    ].map((q) => ({ sourcePage: 1, sourceTask: 0, figure: [], ...q }));
    return {
      choices: [{ message: { content: JSON.stringify({ questions }) } }],
    };
  };
  const service = new CoursesService(local, router);
  const taskFile = await service.upload(cabinetId, id, "ДЗ.docx", docx);
  const keyFile = await service.upload(
    cabinetId,
    id,
    "Проверка.txt",
    Buffer.from("Проверочный ключ"),
  );
  const edit = await service.get(cabinetId, id);
  const sectionIndex = edit.outline.sections.length - 1;
  edit.outline.sections[sectionIndex].children[0].children[0].materials.push(
    { type: "file", title: "Документ", path: taskFile.path, hidden: true },
    { type: "file", title: "Ответы", path: keyFile.path, hidden: true },
  );
  const saved = await service.update(
    cabinetId,
    id,
    edit.version,
    meta,
    edit.outline,
  );
  const { homeworkId } = await service.createHomework(
    cabinetId,
    id,
    saved.version,
    [sectionIndex, 0, 0],
    taskFile.path,
    keyFile.path,
  );
  const view = (await sharing.detail(req, id)).outline.sections[sectionIndex]
    .children[0].children[0];
  assert.equal(view.materials.length, 0);
  assert(view.works.some((w) => w.id === homeworkId));
  const work = await sharing.homework(req, id, homeworkId);
  const ws = new WorkService(local, router);
  const account = auth.authenticate();
  const initial = await ws.start(account, work.id);
  assert.equal(initial.questions.length, 11);
  for (const q of initial.questions) {
    for (const key of ["correct", "reference", "target", "rubric", "matches"])
      assert(!(key in q));
  }
  const imageId = initial.questions[10].imageId;
  const learning = new LearningController(auth, local, router);
  await learning.figure(req, imageId);
  const png = await readObject("figures/" + cabinetId + "/" + imageId);
  const files = new WorkFilesController(auth, local);
  await files.upload(req, work.id, png, "answer.png", "10");
  assert.equal((await files.studentList(req, work.id)).length, 1);
  const answers = [
    [1],
    [0, 2],
    [1, 0],
    [1, 0],
    "4",
    ["три"],
    ["Москва"],
    "сумма",
    [1, 0],
    ["9", "16"],
    null,
  ];
  const draft = await ws.studentSave(
    account,
    work.id,
    { version: initial.version, answers },
    false,
  );
  assert.deepEqual((await ws.studentDetail(account, work.id)).answers, answers);
  const done = await ws.studentSave(
    account,
    work.id,
    { version: draft.version, answers },
    true,
  );
  assert.deepEqual(done.points, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, null]);
  assert.equal(done.score, null);
  await ws.review(cabinetId, work.id, {
    version: done.version,
    score: 11,
    feedback: "Верно",
  });
  assert.equal((await ws.studentDetail(account, work.id)).score, 11);
}
