import assert from "node:assert/strict";
import test from "node:test";

import { nightlyRateGbp, parseStayPreferences, stayTotalGbp } from "./stay.ts";

test("stay search accepts the selected budget and rooms and supports older requests", () => {
  assert.deepEqual(parseStayPreferences({ adults: 4, rooms: 2, budget: "mid" }), {
    preferences: { adults: 4, rooms: 2, budget: "mid" },
  });
  assert.deepEqual(parseStayPreferences({ adults: 3 }), {
    preferences: { adults: 3, rooms: 1, budget: "any" },
  });
  for (const invalid of [{ rooms: 0 }, { rooms: 1.5 }, { adults: 2, rooms: 3 }, { budget: "luxury" }]) {
    assert.ok("error" in parseStayPreferences(invalid));
  }
});

test("stay total covers every room and night at the displayed nightly rate", () => {
  const rate = nightlyRateGbp(119.60);
  assert.equal(rate, 120);
  assert.equal(stayTotalGbp(rate, { rooms: 2, nights: 4 }), 960);
  assert.equal(stayTotalGbp(rate, { rooms: 1, nights: 1 }), 120);
  for (const invalid of [undefined, null, "120", 0, -5, Infinity]) {
    assert.equal(stayTotalGbp(nightlyRateGbp(invalid), { rooms: 2, nights: 4 }), null);
  }
});
