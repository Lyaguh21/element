import assert from "node:assert/strict";
import test from "node:test";
import { WorkService } from "../dist/work/work.service.js";
test("review stores item marks and rejects inconsistent totals or invalid marks", async () => {
  const row = {
    id: "work",
    studentId: "s",
    student: { account: { name: "Test" } },
    submittedAt: new Date(),
    assignment: {
      questions: [
        { type: "short_answer", correct: ["A"] },
        { type: "file_answer", maxScore: 3 },
      ],
    },
    answers: ["A", null],
  };
  const db = {
    workDelivery: {
      findFirst: async () => row,
      updateMany: async ({ data }) => {
        Object.assign(row, data);
        return { count: 1 };
      },
    },
    telegramLink: { findMany: async () => [] },
    $transaction: async (action) => action(db),
  };
  const service = new WorkService(db);
  const review = (points) =>
    service.review("cabinet", "work", {
      version: 1,
      feedback: "OK",
      score: 3,
      points,
    });
  for (const points of [[1, 1], [2, 1], [3], [0.5, 2.5]])
    await assert.rejects(review(points), { status: 400 });
  const result = await review([1, 2]);
  assert.deepEqual(result.points, [1, 2]);
  assert.equal(result.score, 3);
});
