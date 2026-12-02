import assert from "node:assert/strict";
import test from "node:test";

import { defaultPlanning, dismissCheck, setStatus } from "./planning.ts";
import { tripHealth, type HealthInput } from "./trip-health.ts";

const healthy: HealthInput = {
  days: 1,
  startDate: "2026-05-15",
  itinerary: [{ number: 1, title: "Arrival", bullets: [{ time: "Morning", items: ["Coffee"] }] }],
  places: [{ name: "Gion", category: "neighbourhood", description: "x", lat: 35, lng: 135 }],
  restaurants: [["Ain Soph", "Ginza", "Pancakes"]],
  neighborhoods: [],
  planning: defaultPlanning(),
};

test("a complete basic trip is good at 100", () => {
  const h = tripHealth(healthy);
  assert.equal(h.severity, "good");
  assert.equal(h.score, 100);
  assert.deepEqual(h.checks, []);
  assert.equal(h.readiness.total, 1);
});

test("missing dates and short coverage; risks sort first", () => {
  const h = tripHealth({ ...healthy, days: 3, startDate: null });
  assert.equal(h.severity, "risk");
  assert.deepEqual(h.checks.map((c) => c.id), ["itinerary-days-short", "missing-start-date"]);
  assert.equal(h.score, 100 - 28 - 14);
});

test("each empty day is its own check with a day pointer", () => {
  const h = tripHealth({
    ...healthy,
    days: 3,
    itinerary: [
      ...healthy.itinerary,
      { number: 2, title: "", bullets: [] },
      { number: 3, title: "", bullets: [{ time: "Evening", items: [] }] },
    ],
  });
  const empty = h.checks.filter((c) => c.id.startsWith("empty-day-"));
  assert.deepEqual(empty.map((c) => c.day), [2, 3]);
});

test("open bookings and maybes are watch checks with filters", () => {
  const h = tripHealth({ ...healthy, planning: setStatus(undefined, "day-1-morning-0", "needs_booking") });
  assert.equal(h.severity, "watch");
  assert.equal(h.checks[0].id, "needs-booking");
  assert.equal(h.checks[0].filter, "needs_booking");
  const m = tripHealth({ ...healthy, planning: setStatus(undefined, "day-1-morning-0", "maybe") });
  assert.equal(m.checks[0].id, "maybe-decisions");
  assert.equal(m.checks[0].filter, "maybe");
});

test("unmapped places and missing restaurants are flagged", () => {
  const h = tripHealth({ ...healthy, places: [{ ...healthy.places[0], lat: null, lng: null }], restaurants: [] });
  assert.deepEqual(h.checks.map((c) => c.id).sort(), ["no-mapped-places", "no-restaurants"]);
});

test("dismissed checks are hidden and stop costing score", () => {
  const h = tripHealth({ ...healthy, startDate: null, planning: dismissCheck(undefined, "missing-start-date") });
  assert.equal(h.severity, "good");
  assert.equal(h.score, 100);
  assert.equal(h.hiddenCount, 1);
});

test("score never goes below zero", () => {
  const h = tripHealth({
    ...healthy,
    days: 9,
    startDate: null,
    itinerary: Array.from({ length: 5 }, (_, i) => ({ number: i + 1, title: "", bullets: [] })),
  });
  assert.equal(h.score, 0);
});
