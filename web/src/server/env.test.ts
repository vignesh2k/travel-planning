import assert from "node:assert/strict";
import test from "node:test";

import { readServerEnv } from "./env.ts";

const FULL = {
  OPENROUTER_API_KEY: "or",
  GOOGLE_MAPS_API_KEY: "gm",
  NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "sr",
};

test("readServerEnv names the missing key", () => {
  const { OPENROUTER_API_KEY: _, ...rest } = FULL;
  assert.throws(() => readServerEnv(rest), /OPENROUTER_API_KEY/);
});

test("readServerEnv returns values when all keys are set", () => {
  assert.deepEqual(readServerEnv(FULL), {
    openrouterKey: "or",
    googleMapsKey: "gm",
    supabaseUrl: "https://x.supabase.co",
    serviceRoleKey: "sr",
  });
});
