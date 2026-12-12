import assert from "node:assert/strict";
import test from "node:test";
import { matchesSearch } from "../src/features/cabinet-search/model/matches-search.ts";

test("search matches Cyrillic across fields regardless of case and spacing", () => {
  assert.equal(
    matchesSearch("  СОКОЛОВА  ученица ", "Мария Соколова", "Ученица"),
    true,
  );
});

test("search equates е and ё and requires every word", () => {
  assert.equal(matchesSearch("артем", "Артём"), true);
  assert.equal(matchesSearch("артем химия", "Артём"), false);
});
