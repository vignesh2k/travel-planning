import assert from "node:assert/strict";
import test from "node:test";

import {
  dayLabels,
  defaultGuideSections,
  formatMoney,
  guideFilename,
  guideSubtitle,
  mapWithLimit,
  normalizeCosts,
  normalizeGuideDay,
  parseGuideRequest,
  sectionSummary,
  visibleGuideSections,
} from "./guide-options.ts";

test("parseGuideRequest defaults everything on and editorial", () => {
  assert.deepEqual(parseGuideRequest(null, true), {
    sections: { food: true, photos: true, tips: true, costs: true },
    style: "editorial",
  });
});

test("parseGuideRequest honours flags and style, drops costs for viewers", () => {
  const body = { sections: { food: false, photos: true, tips: false, costs: true }, style: "compact" };
  assert.deepEqual(parseGuideRequest(body, true).sections, { food: false, photos: true, tips: false, costs: true });
  assert.equal(parseGuideRequest(body, false).sections.costs, false);
  assert.equal(parseGuideRequest(body, false).style, "compact");
  assert.equal(parseGuideRequest({ style: "fancy" }, true).style, "editorial");
});

test("visible sections and defaults hide costs from non-owners", () => {
  assert.deepEqual(visibleGuideSections(false), ["food", "photos", "tips"]);
  assert.equal(visibleGuideSections(true).length, 4);
  assert.equal(defaultGuideSections(false).costs, false);
});

test("sectionSummary reads naturally", () => {
  assert.equal(sectionSummary({ food: false, photos: false, tips: false, costs: false }), "Timed schedule");
  assert.equal(sectionSummary({ food: true, photos: false, tips: false, costs: false }), "Timed schedule and food spots");
  assert.equal(
    sectionSummary({ food: true, photos: true, tips: false, costs: true }, false),
    "Timed schedule, food spots and photo spots",
  );
});

test("dayLabels with and without a start date", () => {
  assert.deepEqual(dayLabels(2, null), ["Day 1", "Day 2"]);
  assert.deepEqual(dayLabels(2, "2026-03-02"), ["Day 1 · Mon 2 Mar", "Day 2 · Tue 3 Mar"]);
  assert.deepEqual(dayLabels(1, "not-a-date"), ["Day 1"]);
});

test("guideSubtitle formats ranges", () => {
  assert.equal(guideSubtitle(4, null), "4 days · curated by Atlas");
  assert.equal(guideSubtitle(4, "2026-03-03"), "3–6 March 2026 · 4 days");
  assert.equal(guideSubtitle(3, "2026-03-30"), "30 March – 1 April 2026 · 3 days");
  assert.equal(guideSubtitle(3, "2026-12-31"), "31 December 2026 – 2 January 2027 · 3 days");
  assert.equal(guideSubtitle(1, "2026-03-03"), "3 March 2026 · 1 day");
});

test("guideFilename is ascii-safe", () => {
  assert.equal(guideFilename("São Paulo, Brazil"), "Sao_Paulo_Brazil_travel_guide.pdf");
  assert.equal(guideFilename("東京"), "Atlas_travel_guide.pdf");
});

test("normalizeGuideDay coerces sloppy model output", () => {
  const day = normalizeGuideDay(
    {
      title: "  Tiles   and tascas ",
      schedule: [{ time: "09:00", activity: "Coffee at Fábrica", note: null }, { time: "10:00" }, "junk"],
      food_spots: [{ name: "Taberna", area: "Baixa", meal: "Lunch", notes: "Bacalhau ~€18pp" }, { area: "x" }],
      photo_spots: [{ location: "Miradouro", best_time: "Sunset", what: "Wide" }],
      tips: ["Cash only", 3, ""],
    },
    2,
    "Day 2",
    "Fallback",
  );
  assert.equal(day.title, "Tiles and tascas");
  assert.deepEqual(day.schedule, [{ time: "09:00", activity: "Coffee at Fábrica", note: "" }]);
  assert.deepEqual(day.food, [{ name: "Taberna", area: "Baixa", meal: "Lunch", note: "Bacalhau ~€18pp" }]);
  assert.deepEqual(day.photos, [{ location: "Miradouro", when: "Sunset", what: "Wide" }]);
  assert.deepEqual(day.tips, ["Cash only"]);
  assert.equal(normalizeGuideDay("nope", 1, "Day 1", "Fallback").title, "Fallback");
});

test("normalizeCosts totals and rejects junk", () => {
  const c = normalizeCosts({ currency: "eur", lodging: 600, food: "€240", activities: 90.4, transport: -5, note: "per person" });
  assert.ok(c);
  assert.equal(c.currency, "EUR");
  assert.deepEqual(c.lines.map((l) => l.amount), [600, 240, 90, 0]);
  assert.equal(c.total, 930);
  assert.equal(normalizeCosts({ currency: "EUR" }), null);
  assert.equal(normalizeCosts({ currency: "euro", lodging: 5 }), null);
});

test("formatMoney falls back for unknown currencies", () => {
  assert.equal(formatMoney(1200, "EUR"), "€1,200");
  assert.match(formatMoney(5, "ZZZ"), /5/);
});

test("mapWithLimit keeps order and caps concurrency", async () => {
  let inFlight = 0;
  let peak = 0;
  const out = await mapWithLimit([5, 1, 4, 2, 3], 2, async (n) => {
    inFlight++;
    peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, n * 3));
    inFlight--;
    return n * 10;
  });
  assert.deepEqual(out, [50, 10, 40, 20, 30]);
  assert.equal(peak, 2);
});
