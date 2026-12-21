import { AdminService } from "../dist/admin/admin.service.js";
import assert from "node:assert/strict";
import test from "node:test";
import {
  telegramPreference,
  telegramRoleScope,
  telegramText,
} from "../dist/telegram/telegram-events.js";

test("bug reports target opted-in administrators and expose only generic wording", () => {
  assert.deepEqual(telegramRoleScope("BUG_REPORT"), { role: "ADMIN" });
  assert.equal(telegramPreference.BUG_REPORT, "notifyBugReports");
  assert.equal(
    telegramText.BUG_REPORT,
    "В Элементе новое обращение в поддержку.",
  );
  assert.ok(!telegramRoleScope("PAYMENT").role.in.includes("ADMIN"));
  assert.ok(!telegramRoleScope("REVIEWED").role.in.includes("ADMIN"));
});

test("a new report queues a link for a subscribed admin without sending report data", async (t) => {
  const original = process.env.TELEGRAM_BOT_TOKEN;
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
  t.after(() => {
    if (original === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = original;
  });

  const notices = [];
  const tx = {
    bugReport: { create: async () => ({ id: "report", status: "OPEN" }) },
    account: {
      findMany: async ({ where }) => {
        assert.equal(where.role, "ADMIN");
        return [{ id: "admin" }];
      },
    },
    telegramLink: {
      findMany: async ({ where }) => {
        assert.equal(where.notifyBugReports, true);
        assert.equal(where.account.role, "ADMIN");
        return [{ accountId: "admin" }];
      },
    },
    telegramNotice: { createMany: async ({ data }) => notices.push(...data) },
  };
  const service = new AdminService({ $transaction: (run) => run(tx) });
  const result = await service.reportBug(
    { id: "reporter", mustChangePassword: false },
    "Private report title",
    "Private report description",
  );

  assert.equal(result.id, "report");
  assert.deepEqual(notices, [
    {
      accountId: "admin",
      kind: "BUG_REPORT",
      eventKey: "bug@report",
      path: "/admin?tab=bugs",
    },
  ]);
});
