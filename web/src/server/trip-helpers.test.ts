import assert from "node:assert/strict";
import test from "node:test";

import { centroid, draftSweepCutoff, makeSlug } from "./trip-helpers.ts";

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
