import "dotenv/config";
import assert from "node:assert/strict";
import { Database } from "../dist/database.js";
import { CalendarService } from "../dist/calendar/calendar.service.js";
import { metered, usedTokens } from "../dist/learning/ai-limit.js";

const db = new Database();
const rollback = new Error("rollback");
try {
  await db.$transaction(async (tx) => {
    const local = new Proxy(tx, {
      get: (target, key) =>
        key === "$transaction" ? (cb) => cb(tx) : target[key],
    });
    const { id: studentId, cabinetId } =
      await tx.studentProfile.findFirstOrThrow({ where: { archived: false } });
    const calendar = new CalendarService(local);
    const startsAt = new Date("2025-01-01T10:00Z");
    const input = {
      title: "Smoke",
      startsAt,
      kind: "STUDENT",
      recipientId: studentId,
      duration: 60,
      weekly: false,
    };
    const list = async (id) =>
      (
        await calendar.list(
          { cabinetId, role: "TUTOR" },
          startsAt,
          new Date("2025-01-10"),
        )
      ).filter((e) => e.lesson.id === id);
    const { id } = await calendar.create(cabinetId, input);
    await calendar.update(cabinetId, id, { ...input, duration: 45 });
    assert.equal((await list(id))[0].lesson.duration, 45);
    await calendar.cancel(cabinetId, id);
    assert.equal((await list(id)).length, 0);
    const series = await calendar.create(cabinetId, { ...input, weekly: true });
    await calendar.cancel(cabinetId, series.id, startsAt);
    const [second] = await list(series.id);
    assert.equal(second.date.toISOString(), "2025-01-08T10:00:00.000Z");
    await tx.lessonLedger.create({
      data: {
        cabinetId,
        studentId,
        lessonId: series.id,
        originalAt: second.date,
        chargeKopecks: 100,
        paidKopecks: 100,
        paidAt: second.date,
      },
    });
    await assert.rejects(
      calendar.cancel(cabinetId, series.id, second.date),
      /оплата/,
    );
    const before = await usedTokens(tx, cabinetId);
    await tx.cabinet.update({
      where: { id: cabinetId },
      data: { aiLimit: before + 42 },
    });
    const ask = () =>
      metered(local, cabinetId, "COURSE_CHAT", async () => ({
        usage: { prompt_tokens: 32, completion_tokens: 10 },
      }));
    await ask();
    assert.equal(await usedTokens(tx, cabinetId), before + 42);
    await assert.rejects(ask(), /Лимит токенов/);
    throw rollback;
  });
} catch (error) {
  if (error !== rollback) throw error;
  console.log("Calendar and AI usage checks passed, transaction rolled back");
} finally {
  await db.$disconnect();
}
