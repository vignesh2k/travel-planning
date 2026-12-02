import assert from "node:assert/strict";
import test from "node:test";

import { centroid, draftSweepCutoff, forViewer, makeSlug, parseStartDate, retryOnce, swapRestaurant } from "./trip-helpers.ts";

test("makeSlug strips accents and punctuation and adds days + random suffix", () => {
  assert.match(makeSlug("São Miguel, Azores", 5), /^sao-miguel-azores-5d-[a-z0-9]{6}$/);
});

test("makeSlug falls back when destination has no usable characters", () => {
  assert.match(makeSlug("東京", 3), /^trip-3d-[a-z0-9]{6}$/);
});

test("centroid averages only places with coordinates", () => {
  assert.deepEqual(centroid([{ lat: 1, lng: 1 }, { lat: 3, lng: 3 }, { lat: null, lng: null }]), { lat: 2, lng: 2 });
  assert.deepEqual(centroid([]), { lat: null, lng: null });
});

test("draftSweepCutoff spares drafts younger than the max generation time", () => {
  assert.equal(draftSweepCutoff(new Date("2026-12-02T12:00:00Z")), "2026-12-02T11:54:00.000Z");
});

test("swapRestaurant replaces the matching row in place (case-insensitive) and drops a duplicate of the new one", () => {
  const rows = [["A", "x", "1"], ["B", "y", "2"], ["C", "z", "3"]];
  assert.deepEqual(swapRestaurant(rows, "b", ["D", "w", "4", "why"]), [["A", "x", "1"], ["D", "w", "4"], ["C", "z", "3"]]);
  assert.deepEqual(swapRestaurant(rows, "C", ["A", "x2", "1"]), [["B", "y", "2"], ["A", "x2", "1"]]);
});

test("swapRestaurant returns null when the original isn't there", () => {
  assert.equal(swapRestaurant([["A", "x", "1"]], "Nope", ["D", "w", "4"]), null);
});

test("parseStartDate accepts real ISO dates or null, rejects junk", () => {
  assert.equal(parseStartDate("2026-12-24"), "2026-12-24");
  assert.equal(parseStartDate(null), null);
  assert.equal(parseStartDate("2026-02-30"), undefined);
  assert.equal(parseStartDate("24/12/2026"), undefined);
  assert.equal(parseStartDate(42), undefined);
});

test("retryOnce retries a single failure and surfaces a second one", async () => {
  let calls = 0;
  assert.equal(await retryOnce(async () => (++calls === 1 ? Promise.reject(new Error("blip")) : "ok"), 0), "ok");
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(retryOnce(async () => { calls++; throw new Error("down"); }, 0), /down/);
  assert.equal(calls, 2);
});

test("forViewer hides the share token from people who don't own the trip", () => {
  const trip = { slug: "x", share_token: "secret", is_owner: false };
  assert.equal(forViewer(trip).share_token, null);
  assert.equal(forViewer({ ...trip, is_owner: true }).share_token, "secret");
});
