import assert from "node:assert/strict";
import test from "node:test";

import { findActiveTrip } from "./active-trip.ts";

const trip = (slug: string, start: string | null, days: number, created = "2026-01-01T00:00:00Z") => ({
  id: slug, slug, destination: slug, days, start_date: start, centroid_lat: null, centroid_lng: null, created_at: created,
});
const at = (iso: string) => new Date(`${iso}T10:00:00`);

test("findActiveTrip returns the day number for a trip in progress", () => {
  const out = findActiveTrip([trip("lisbon", "2026-12-01", 4)], at("2026-12-03"));
  assert.equal(out?.trip.slug, "lisbon");
  assert.equal(out?.dayNumber, 3);
  assert.equal(out?.totalDays, 4);
});

test("findActiveTrip ignores trips without dates, finished, or not started", () => {
  const trips = [trip("nodate", null, 3), trip("past", "2026-11-01", 3), trip("future", "2026-12-20", 3)];
  assert.equal(findActiveTrip(trips, at("2026-12-03")), null);
  assert.equal(findActiveTrip([trip("edge", "2026-12-01", 3)], at("2026-12-04")), null);
});

test("findActiveTrip prefers the most recently created on overlap", () => {
  const out = findActiveTrip([trip("a", "2026-12-01", 5, "2026-01-01T00:00:00Z"), trip("b", "2026-12-02", 5, "2026-02-01T00:00:00Z")], at("2026-12-03"));
  assert.equal(out?.trip.slug, "b");
  assert.equal(out?.dayNumber, 2);
});

test("nextTrip finds the soonest upcoming dated trip", async () => {
  const { nextTrip } = await import("./active-trip.ts");
  const out = nextTrip([trip("far", "2027-03-01", 3), trip("soon", "2026-12-20", 3), trip("nodate", null, 2)], at("2026-12-03"));
  assert.equal(out?.trip.slug, "soon");
  assert.equal(out?.daysUntil, 17);
});
