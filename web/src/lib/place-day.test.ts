import assert from "node:assert/strict";
import test from "node:test";

import { placeDay } from "./place-day.ts";

const itinerary = [
  { number: 1, title: "Alfama", bullets: [{ time: "Morning" as const, items: ["Coffee at Copenhagen Coffee Lab"] }] },
  { number: 2, title: "Belém", bullets: [{ time: "Afternoon" as const, items: ["Queue at Pastéis de Belém for custard tarts"] }] },
];
const p = (name: string, day?: number) => ({ name, category: "restaurant" as const, description: "", lat: 1, lng: 1, ...(day ? { day } : {}) });

test("placeDay prefers the explicit day", () => {
  assert.equal(placeDay(p("Anything", 4), itinerary), 4);
});

test("placeDay falls back to matching the name (before the comma) in bullets", () => {
  assert.equal(placeDay(p("Pastéis de Belém, Lisbon, Portugal"), itinerary), 2);
  assert.equal(placeDay(p("copenhagen coffee lab, Lisbon"), itinerary), 1);
});

test("placeDay returns null when nothing matches", () => {
  assert.equal(placeDay(p("Sintra Palace, Sintra"), itinerary), null);
});
