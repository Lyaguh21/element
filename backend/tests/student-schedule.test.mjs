import assert from "node:assert/strict";
import { test } from "node:test";
import { CalendarService } from "../dist/calendar/calendar.service.js";
import { allocateLessonPackages } from "../dist/calendar/student-schedule.js";

const date = (day) => new Date(Date.UTC(2026, 11, day));
const lesson = (id, fields = {}) => ({
  id, kind: "STUDENT", recipientId: "student", title: "Занятие", duration: 60,
  startsAt: date(1), endsBefore: null, weekly: true, overrides: [], ...fields,
});

test("a student cutoff keeps history and a future occurrence assigned to another student", async () => {
  const series = lesson("series", {
    recipientEndsBefore: date(10),
    overrides: [
      { originalAt: date(15), startsAt: null },
      { originalAt: date(22), startsAt: date(23), kind: "STUDENT",
        recipientId: "other", title: "Перенос", duration: 60 },
    ],
  });
  const single = lesson("single", { startsAt: date(20), weekly: false, recipientEndsBefore: date(10) });
  const calendar = new CalendarService({
    scheduledLesson: { findMany: async () => [series, single] },
  });
  const entries = await calendar.list({ role: "TUTOR", cabinetId: "cabinet" }, date(1), date(29));
  assert.deepEqual(entries.map(({ date, lesson }) => [date.getUTCDate(), lesson.recipient]), [
    [1, "student"], [8, "student"], [23, "other"],
  ]);
});

test("ending a series also cancels occurrences moved into the future", async () => {
  const writes = [];
  const db = {
    scheduledLesson: {
      findFirst: async () => lesson("series"),
      updateMany: async (args) => { writes.push(args); return { count: 1 }; },
    },
    scheduledLessonOverride: {
      updateMany: async (args) => { writes.push(args); return { count: 1 }; },
    },
    $transaction: async (fn) => fn(db),
  };
  await new CalendarService(db).cancel("cabinet", "series");
  assert.equal(writes[1].where.lessonId, "series");
  assert.equal(writes[1].where.startsAt.gte, writes[0].data.endsBefore);
  assert.equal(writes[1].data.startsAt, null);
});

test("completed lessons use the oldest available package and cannot use a later purchase", () => {
  const packs = [
    { id: "first", purchasedAt: date(3), lessonCount: 2, priceKopecks: 10000 },
    { id: "second", purchasedAt: date(9), lessonCount: 3, priceKopecks: 15000 },
  ];
  const result = allocateLessonPackages(packs, [date(1), date(3), date(4), date(7), date(10)]);
  assert.deepEqual(result.map(({ remaining }) => remaining), [0, 2]);
});
