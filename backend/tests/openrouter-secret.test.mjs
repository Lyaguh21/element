import assert from "node:assert/strict";
import test from "node:test";
import {
  sealOpenRouterKey,
  openOpenRouterKey,
} from "../dist/learning/openrouter-secret.js";
import { monthlyBudget } from "../dist/learning/ai-limit.js";

test("private OpenRouter keys are encrypted and bound to the cabinet", (t) => {
  process.env.OPENROUTER_SECRET_ENCRYPTION_KEY = "a3".repeat(32);
  t.after(() => delete process.env.OPENROUTER_SECRET_ENCRYPTION_KEY);
  const value = "test-only";
  const sealed = sealOpenRouterKey(value, "cabinet-a");
  assert.ok(!sealed.includes(value));
  assert.notEqual(sealed, sealOpenRouterKey(value, "cabinet-a"));
  assert.equal(openOpenRouterKey(sealed, "cabinet-a"), value);
  assert.throws(() => openOpenRouterKey(sealed, "cabinet-b"));
});
test("monthly budgets match the subscription", () => {
  assert.equal(monthlyBudget("BASIC"), 3_000_000);
  assert.equal(monthlyBudget("PRO"), 10_000_000);
});
