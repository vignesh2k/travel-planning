import assert from "node:assert/strict";
import test from "node:test";

import {
  activityId,
  activityStatus,
  defaultPlanning,
  dismissCheck,
  ensurePlanning,
  filterCounts,
  listActivities,
  matchesFilter,
  NOTE_MAX,
  parsePlanning,
  readiness,
  restoreChecks,
  setNote,
  setStatus,
} from "./planning.ts";
import type { ItineraryDay } from "./types.ts";

const itinerary: ItineraryDay[] = [
  {
    number: 1,
    title: "Alfama",
    bullets: [
      { time: "Morning", items: ["Castle", "Coffee"] },
      { time: "Evening", items: ["Fado"] },
    ],
  },
  { number: 2, title: "Belém", bullets: [{ time: "Afternoon", items: ["Tower"] }] },
];

test("activityId keeps the v1 key format", () => {
  assert.equal(activityId(2, "Afternoon", 3), "day-2-afternoon-3");
});

test("ensurePlanning fills in missing fields", () => {
  assert.deepEqual(ensurePlanning(undefined), defaultPlanning());
  assert.deepEqual(ensurePlanning({ statuses: { a: "booked" } }).statuses, { a: "booked" });
});

test("listActivities indexes every item with its status and note", () => {
  const planning = { ...defaultPlanning(), statuses: { "day-1-morning-1": "booked" as const }, notes: { "day-2-afternoon-0": "Buy online" } };
  const acts = listActivities(itinerary, planning);
  assert.equal(acts.length, 4);
  assert.deepEqual(acts[1], { id: "day-1-morning-1", day: 1, time: "Morning", index: 1, text: "Coffee", status: "booked" });
  assert.equal(acts[3].note, "Buy online");
  assert.equal(acts[0].status, "idea");
  assert.equal(activityStatus(planning, 1, "Morning", 1), "booked");
  assert.equal(activityStatus(undefined, 1, "Morning", 1), "idea");
});

test("readiness counts statuses and ignores keys for removed items", () => {
  const planning = {
    ...defaultPlanning(),
    statuses: {
      "day-1-morning-0": "paid" as const,
      "day-1-morning-1": "needs_booking" as const,
      "day-1-evening-0": "maybe" as const,
      "day-2-afternoon-0": "skip" as const,
      "day-9-morning-0": "booked" as const,
    },
  };
  assert.deepEqual(readiness(itinerary, planning), {
    total: 4,
    confirmed: 1,
    booked: 0,
    paid: 1,
    needsBooking: 1,
    maybe: 1,
    ideas: 0,
    skipped: 1,
    open: 2,
  });
});

test("filters group statuses", () => {
  assert.ok(matchesFilter("paid", "booked"));
  assert.ok(matchesFilter("maybe", "open"));
  assert.ok(!matchesFilter("idea", "open"));
  const counts = filterCounts(listActivities(itinerary, setStatus(undefined, "day-1-morning-0", "needs_booking")));
  assert.deepEqual(counts, { all: 4, open: 1, needs_booking: 1, maybe: 0, booked: 0, skip: 0 });
});

test("setStatus is immutable and stores idea as absence", () => {
  const a = defaultPlanning();
  const b = setStatus(a, "x", "booked");
  assert.deepEqual(a.statuses, {});
  assert.deepEqual(b.statuses, { x: "booked" });
  assert.deepEqual(setStatus(b, "x", "idea").statuses, {});
});

test("setNote trims blanks and caps length", () => {
  const a = setNote(undefined, "x", "Table for two");
  assert.equal(a.notes.x, "Table for two");
  assert.deepEqual(setNote(a, "x", "   ").notes, {});
  assert.equal(setNote(a, "x", "y".repeat(900)).notes.x.length, NOTE_MAX);
});

test("dismissCheck dedupes and restoreChecks clears", () => {
  const a = dismissCheck(dismissCheck(undefined, "needs-booking"), "needs-booking");
  assert.deepEqual(a.dismissed_health_checks, ["needs-booking"]);
  assert.deepEqual(restoreChecks(a).dismissed_health_checks, []);
});

test("parsePlanning accepts a valid payload and normalises it", () => {
  const r = parsePlanning({
    statuses: { a: "booked", b: "idea" },
    notes: { a: "ok", b: " " },
    dismissed_health_checks: ["x", "x"],
    last_editor_version: 1,
  });
  assert.ok(r.ok);
  if (r.ok) {
    assert.deepEqual(r.planning, { statuses: { a: "booked" }, notes: { a: "ok" }, dismissed_health_checks: ["x"], last_editor_version: 1 });
  }
});

test("parsePlanning rejects bad shapes", () => {
  assert.equal(parsePlanning(null).ok, false);
  assert.equal(parsePlanning([]).ok, false);
  assert.equal(parsePlanning({ statuses: { a: "done" } }).ok, false);
  assert.equal(parsePlanning({ statuses: [] }).ok, false);
  assert.equal(parsePlanning({ notes: { a: 3 } }).ok, false);
  assert.equal(parsePlanning({ notes: { a: "y".repeat(NOTE_MAX + 1) } }).ok, false);
  assert.equal(parsePlanning({ dismissed_health_checks: [1] }).ok, false);
  assert.equal(parsePlanning({ dismissed_health_checks: "x" }).ok, false);
});
