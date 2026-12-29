import assert from "node:assert/strict";
import test from "node:test";

import { readServerEnv } from "./env.ts";

const FULL = {
  OPENROUTER_API_KEY: "or",
};

test("readServerEnv names the missing key", () => {
  const rest: Record<string, string> = { ...FULL };
  delete rest.OPENROUTER_API_KEY;
  assert.throws(() => readServerEnv(rest), /OPENROUTER_API_KEY/);
});

test("readServerEnv returns values when all keys are set", () => {
  assert.deepEqual(readServerEnv(FULL), {
    openrouterKey: "or",
  });
});
