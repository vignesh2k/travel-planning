import assert from "node:assert/strict";
import test from "node:test";

import { emptyLiveTrip, reducePlan } from "./plan-reducer.ts";

const day = (n: number, title = `D${n}`) => ({ number: n, title, bullets: [{ time: "Morning" as const, items: ["x"] }] });
const place = (name: string, lat: number | null = 1) => ({ name, category: "restaurant" as const, description: "", lat, lng: lat });

test("days arriving out of order end sorted, and a repeated day replaces the earlier one", () => {
  let s = reducePlan(emptyLiveTrip(), { type: "day", day: day(2) });
  s = reducePlan(s, { type: "day", day: day(1) });
  s = reducePlan(s, { type: "day", day: day(2, "Again") });
  assert.deepEqual(s.itinerary.map((d) => [d.number, d.title]), [[1, "D1"], [2, "Again"]]);
});

test("a duplicate place name replaces rather than appends", () => {
  let s = reducePlan(emptyLiveTrip(), { type: "place", place: place("A", null) });
  s = reducePlan(s, { type: "place", place: place("a", 5) });
  assert.equal(s.places.length, 1);
  assert.equal(s.places[0].lat, 5);
});

test("trip event starts streaming; error keeps streamed days", () => {
  let s = reducePlan(emptyLiveTrip(), { type: "trip", slug: "lisbon-4d-abc123", destination: "Lisbon", days: 4, start_date: null });
  assert.equal(s.phase, "streaming");
  assert.equal(s.slug, "lisbon-4d-abc123");
  s = reducePlan(s, { type: "day", day: day(1) });
  s = reducePlan(s, { type: "error", message: "boom" });
  assert.equal(s.phase, "error");
  assert.equal(s.error, "boom");
  assert.equal(s.itinerary.length, 1);
});

test("done sets phase done and status message updates", () => {
  let s = reducePlan(emptyLiveTrip(), { type: "status", message: "Mapping Alfama" });
  assert.equal(s.status, "Mapping Alfama");
  s = reducePlan(s, { type: "done", slug: "x" });
  assert.equal(s.phase, "done");
});

test("warning events are kept for display and survive done", () => {
  let s = reducePlan(emptyLiveTrip(), { type: "warning", message: "Cut short" });
  s = reducePlan(s, { type: "done", slug: "x" });
  assert.equal(s.warning, "Cut short");
  assert.equal(s.phase, "done");
});
