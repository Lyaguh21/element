import assert from "node:assert/strict";
import test from "node:test";
import { FinanceService } from "../dist/finance/finance.service.js";
import { FinanceController } from "../dist/finance/finance.controller.js";

function fixture() {
  const writes = [];
  const db = {
    $transaction: (run) =>
      run({
        lessonLedger: {
          updateMany: async ({ where, data }) => {
            writes.push([where.lessonId, data.paidKopecks, data.paidAt]);
            return { count: 1 };
          },
        },
      }),
  };
  const service = new FinanceService(db, {});
  service.rows = async () =>
    ["02", "01"].map((id) => ({
      id,
      lessonId: id,
      date: "2026-01-" + id,
      originalAt: "2026-01-" + id,
      chargeKopecks: 150000,
      paidKopecks: id === "01" ? 50000 : 0,
      version: 1,
    }));
  const controller = new FinanceController(
    {
      authenticate: async () => ({ cabinetId: "cabinet", role: "TUTOR" }),
    },
    service,
  );
  const transfer = (amount, allocations) =>
    controller.transfer(
      { headers: {} },
      {
        studentId: "81d9627b-41a8-4e97-a296-9ef337bd595e",
        amount,
        allocations,
        from: "2026-01-01T00:00:00.000Z",
        to: "2026-02-01T00:00:00.000Z",
        paidAt: "2026-01-04T00:00:00.000Z",
      },
    );
  return { writes, transfer };
}

test("transfer covers the earliest balance and part of the next lesson", async () => {
  const { transfer, writes } = fixture();
  await transfer(125000);
  assert.deepEqual(
    writes.map((row) => row.slice(0, 2)),
    [
      ["01", 150000],
      ["02", 25000],
    ],
  );
});

test("manual transfer skips an earlier lesson and keeps the selected date", async () => {
  const { transfer, writes } = fixture();
  await transfer(75000, [{ id: "02", amount: 75000 }]);
  assert.deepEqual(writes, [["02", 75000, new Date("2026-01-04")]]);
});

test("invalid, duplicate, stale and unrelated allocations cannot update the ledger", async () => {
  const { transfer, writes } = fixture();
  await assert.rejects(
    transfer(50000, [{ id: "01", amount: 20000 }]),
    /не совпадает/,
  );
  await assert.rejects(
    transfer(50000, Array(2).fill({ id: "01", amount: 25000 })),
    /распределение/,
  );
  await assert.rejects(
    transfer(120000, [{ id: "01", amount: 120000 }]),
    /изменился/,
  );
  await assert.rejects(
    transfer(50000, [{ id: "03", amount: 50000 }]),
    /изменился/,
  );
  assert.deepEqual(writes, []);
});
