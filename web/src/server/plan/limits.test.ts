import assert from "node:assert/strict";
import test from "node:test";

import { plannerMaxTokens, truncationWarning } from "./limits.ts";

test("plannerMaxTokens grows with trip length within bounds", () => {
  assert.equal(plannerMaxTokens(3), 16000);
  assert.ok(plannerMaxTokens(14) > plannerMaxTokens(7));
  assert.equal(plannerMaxTokens(21), 32000);
});

test("truncationWarning only fires when output was cut and days are missing", () => {
  assert.equal(truncationWarning("stop", 3, 5), null);
  assert.equal(truncationWarning("length", 5, 5), null);
  assert.equal(truncationWarning("length", 9, 14), "The plan ran long and stopped after day 9 of 14. Ask for the remaining days in the edit box.");
});
