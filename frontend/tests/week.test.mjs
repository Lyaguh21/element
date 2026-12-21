import test from "node:test";
import assert from "node:assert/strict";
import { weeklyWorks } from "../src/pages/dashboard/model/dashboard.ts";
test("week includes earlier assignments submitted now, counts each work once", () => {
  const start = Date.parse("2026-12-21"),
    end = Date.parse("2026-12-28");
  assert.deepEqual(
    weeklyWorks(
      [
        {
          createdAt: "2026-12-18",
          submittedAt: "2026-12-21",
          reviewedAt: "2026-12-22",
        },
        { createdAt: "2026-12-22", submittedAt: "2026-12-23" },
        { createdAt: "2026-12-26", submittedAt: null },
        { createdAt: "2026-12-19", submittedAt: "2026-12-28" },
      ],
      start,
      end,
    ),
    { issued: 2, submitted: 2, total: 3 },
  );
  assert.deepEqual(weeklyWorks([], start, end), {
    issued: 0,
    submitted: 0,
    total: 0,
  });
});
