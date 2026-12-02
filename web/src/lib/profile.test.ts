import assert from "node:assert/strict";
import test from "node:test";

import { cleanProfile } from "./profile.ts";

test("cleanProfile keeps valid fields, trims and caps text", () => {
  assert.deepEqual(cleanProfile({ diet: "  vegetarian ", budget: "mid", pace: "relaxed", interests: [" food ", "art", "", "food"], notes: "x".repeat(900) }), {
    diet: "vegetarian", budget: "mid", pace: "relaxed", interests: ["food", "art"], notes: "x".repeat(500),
  });
});

test("cleanProfile nulls unknown enum values and junk types", () => {
  assert.deepEqual(cleanProfile({ diet: 5, budget: "lavish", pace: "zoom", interests: "food", notes: null }), {
    diet: null, budget: null, pace: null, interests: [], notes: null,
  });
});

test("cleanProfile caps interests at 12 items of 40 chars", () => {
  const out = cleanProfile({ interests: Array.from({ length: 20 }, (_, i) => `i${i}${"z".repeat(60)}`) });
  assert.equal(out.interests.length, 12);
  assert.equal(out.interests[0].length, 40);
});

test("profileSummary renders a sentence for the planner", async () => {
  const { profileSummary } = await import("./profile.ts");
  assert.equal(profileSummary({ diet: "vegetarian", budget: "mid", pace: "relaxed", interests: ["food", "art"], notes: "No early starts" }), "vegetarian. mid budget. relaxed pace. Interests: food, art. No early starts");
  assert.equal(profileSummary(null), "");
});
