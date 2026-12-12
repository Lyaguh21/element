import assert from "node:assert/strict";
import test from "node:test";
import {
  occurrenceDates,
  weekStart,
} from "../src/pages/schedule/model/calendar-dates.ts";
import {
  absoluteTime,
  moscowOffset,
  wallTime,
} from "../src/shared/config/time-zone.ts";

test("weekly recurrence keeps the local time and includes only the requested range", () => {
  const start = new Date("2026-12-04T17:30:00Z");
  const from = new Date("2026-12-07T00:00:00Z");
  const until = new Date("2026-12-20T00:00:00Z");
  assert.deepEqual(
    occurrenceDates(start, from, until, true).map((date) => [
      date.getUTCDate(),
      date.getUTCHours(),
      date.getUTCMinutes(),
    ]),
    [
      [11, 17, 30],
      [18, 17, 30],
    ],
  );
  assert.deepEqual(occurrenceDates(start, from, until, false), []);
});

test("weeks start on Monday, including the previous month", () => {
  assert.equal(weekStart(new Date("2026-12-04T00:00:00Z")).getUTCDate(), 30);
  assert.equal(weekStart(new Date("2026-12-06T00:00:00Z")).getUTCDate(), 30);
});

test("Moscow time stays fixed when display time crosses a date boundary", () => {
  const moscow = new Date("2026-12-04T18:00:00Z");
  const instant = absoluteTime(moscow, moscowOffset);
  assert.equal(instant.toISOString(), "2026-12-04T15:00:00.000Z");
  assert.equal(
    wallTime(instant, 540).toISOString(),
    "2026-12-05T00:00:00.000Z",
  );
  assert.deepEqual(wallTime(instant, moscowOffset), moscow);
});
