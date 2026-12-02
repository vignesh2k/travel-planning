import assert from "node:assert/strict";
import test from "node:test";

import { clampDays, quickBrief } from "./quick-brief.ts";

test("quickBrief reads 'N days in X'", () => {
  assert.deepEqual(quickBrief("5 days in Lisbon, food and fado"), { destination: "Lisbon", days: 5 });
});

test("quickBrief reads a weekend as 2 days", () => {
  assert.deepEqual(quickBrief("weekend in Rome"), { destination: "Rome", days: 2 });
});

test("quickBrief reads 'a week in X' as 7 days", () => {
  assert.deepEqual(quickBrief("a week in Kyoto"), { destination: "Kyoto", days: 7 });
});

test("quickBrief reads 'X for N days'", () => {
  assert.deepEqual(quickBrief("Mexico City for 4 days with friends"), { destination: "Mexico City", days: 4 });
});

test("quickBrief returns null days when no duration is given", () => {
  assert.deepEqual(quickBrief("Lisbon, food and fado"), { destination: null, days: null });
});

test("clampDays defaults to 4 and clamps to 1..21", () => {
  assert.equal(clampDays(undefined), 4);
  assert.equal(clampDays(Number.NaN), 4);
  assert.equal(clampDays(0), 4);
  assert.equal(clampDays(40), 21);
  assert.equal(clampDays("3"), 3);
});
