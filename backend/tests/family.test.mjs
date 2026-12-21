import test from "node:test";
import assert from "node:assert/strict";
import { WorkService } from "../dist/work/work.service.js";
for (const role of ["STUDENT", "PARENT"])
  test(role + " sees only linked homework summaries", async () => {
    const studentId = "child",
      cabinetId = "cabinet";
    const account = {
      role,
      cabinetId,
      id: role === "PARENT" ? "parent" : studentId,
    };
    const db = {
      studentProfile: {
        findFirst: async ({ where }) => {
          assert.deepEqual(where, {
            cabinetId,
            archived: false,
            ...(role === "PARENT"
              ? { parentAccountId: account.id }
              : { id: studentId }),
          });
          return { id: studentId, account: { name: "Test" } };
        },
      },
      studyGroupMember: { findMany: async () => [] },
      workDelivery: { findMany: async () => [] },
      courseEnrollment: {
        findMany: async ({ where }) => {
          assert.deepEqual(where, { cabinetId, studentId });
          return [
            {
              completed: ["lesson"],
              course: {
                id: "course",
                title: "Test",
                outline: {
                  sections: [
                    {
                      children: [
                        {
                          type: "folder",
                          title: "Topic",
                          children: [
                            {
                              type: "lesson",
                              title: "Test",
                              lessonId: "lesson",
                              homeworkIds: ["task", "blank"],
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
                tests: [
                  {
                    id: "task",
                    title: "Test",
                    availableUntil: new Date("2026-12-25"),
                    questions: [{ correct: "secret" }],
                  },
                  { id: "blank", questions: [] },
                ],
              },
            },
          ];
        },
      },
    };
    const service = new WorkService(db);
    const before = await service.family(account);
    assert.equal(
      before.courses[0].lessons[0].done,
      false,
      "a manual mark cannot replace homework",
    );
    service.deliveries = async () => [
      { homeworkId: "task", submittedAt: new Date(), reviewedAt: null },
    ];
    const result = await service.family(account);
    const [lesson] = result.courses[0].lessons;
    assert.equal(lesson.done, true);
    assert.equal(lesson.path, "0.0.0");
    assert.deepEqual(lesson.tasks, [
      {
        id: "task",
        title: "Test",
        count: 1,
        dueAt: new Date("2026-12-25T20:59:59.999Z"),
      },
    ]);
    assert.ok(!JSON.stringify(result).includes("secret"));
  });
test("Unlinked parent cannot read a family dashboard", async () => {
  await assert.rejects(
    new WorkService({ studentProfile: { findFirst: async () => null } }).family(
      { role: "PARENT", id: "parent", cabinetId: "cabinet" },
    ),
    { status: 403 },
  );
});
