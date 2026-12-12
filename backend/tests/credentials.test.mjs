import assert from "node:assert/strict";
import test from "node:test";
import {
  hashPassword,
  verifyPassword,
  normalizeLogin,
} from "../src/auth/credentials.ts";

test("passwords receive independent salts and verify only the original password", async () => {
  const original = "a-local-testing-password";
  const first = await hashPassword(original);
  const second = await hashPassword(original);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(original, first), true);
  assert.equal(await verifyPassword("a-different-password", first), false);
  assert.equal(await verifyPassword(original, "malformed-value"), false);
});

test("global login uniqueness uses a canonical case and trims whitespace", () => {
  assert.equal(normalizeLogin(" Maria.Sokolova "), "maria.sokolova");
  assert.throws(() => normalizeLogin("maria sokolova"));
});
