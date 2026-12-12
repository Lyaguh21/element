import { strict as assert } from "node:assert";
import test from "node:test";
import { bestReviewedAttempts } from "../src/entities/work/model/best-attempts.ts";

test("progress uses the best checked attempt and excludes corrections and drafts", () => {
  const time = "2026-12-10T12:00:00.000Z";
  const initial = {
    id: "original",
    rootId: "original",
    purpose: "INITIAL",
    score: 6,
    maximum: 10,
    reviewedAt: time,
  };
  const worstRepeat = {
    ...initial,
    id: "repeat",
    purpose: "RETAKE",
    score: 5,
    reviewedAt: "2026-12-10T13:00:00.000Z",
  };
  const bestRepeat = { ...worstRepeat, id: "best", score: 8 };
  const correction = {
    ...initial,
    id: "correction",
    purpose: "CORRECTION",
    score: 10,
  };
  const draft = { ...worstRepeat, id: "draft", score: 10, reviewedAt: null };
  const otherAssignment = {
    ...initial,
    id: "other",
    rootId: "other",
    score: 7,
  };
  assert.deepEqual(
    bestReviewedAttempts([
      initial,
      worstRepeat,
      bestRepeat,
      correction,
      draft,
      otherAssignment,
    ]),
    [bestRepeat, otherAssignment],
  );
});
