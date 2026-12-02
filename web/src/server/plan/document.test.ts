import assert from "node:assert/strict";
import test from "node:test";

import { buildDocument, carryOver, itineraryFromMarkdown, normalizeDocument } from "./document.ts";

const DAYS = [
  { number: 1, title: "Alfama", bullets: [{ time: "Morning" as const, items: ["Tram 28", "Miradouro da Graça"] }] },
  { number: 2, title: "Belém", bullets: [
    { time: "Afternoon" as const, items: ["Pastéis de Belém"] },
    { time: "Evening" as const, items: ["Sunset at MAAT"] },
  ] },
];

test("buildDocument markdown round-trips through itineraryFromMarkdown", () => {
  const doc = buildDocument({ days: DAYS, places: [], restaurants: [["Ao 26", "Chiado", "Tofu"]] });
  assert.deepEqual(itineraryFromMarkdown(doc.document_markdown), DAYS);
  assert.deepEqual(doc.itinerary, DAYS);
  assert.match(doc.document_markdown, /\| Ao 26 \| Chiado \| Tofu \|/);
});

test("normalizeDocument falls back to markdown when itinerary is empty", () => {
  const doc = normalizeDocument({ document_markdown: "### Day 1: Alfama\n**Morning:**\n- Tram 28" });
  assert.deepEqual(doc.itinerary, [{ number: 1, title: "Alfama", bullets: [{ time: "Morning", items: ["Tram 28"] }] }]);
});

test("normalizeDocument tolerates garbage", () => {
  for (const raw of [{}, null, "x", { places: "nope", itinerary: 3 }]) {
    const doc = normalizeDocument(raw);
    assert.deepEqual(doc.places, []);
    assert.deepEqual(doc.itinerary, []);
    assert.deepEqual(doc.neighborhoods, []);
    assert.deepEqual(doc.restaurants, []);
    assert.equal(doc.document_markdown, "");
  }
});

test("normalizeDocument keeps existing itinerary and planning state", () => {
  const planning = { statuses: {}, notes: {}, dismissed_health_checks: [], last_editor_version: 2 };
  const doc = normalizeDocument({ document_markdown: "", itinerary: DAYS, planning });
  assert.deepEqual(doc.itinerary, DAYS);
  assert.deepEqual(doc.planning, planning);
});

test("carryOver keeps neighborhoods and planning from the previous document", () => {
  const planning = { statuses: {}, notes: {}, dismissed_health_checks: [], last_editor_version: 1 };
  const prev = { ...buildDocument({ days: DAYS, places: [], restaurants: [] }), neighborhoods: [{ label: "Chiado", description: "d", hotels: [] }], planning };
  const next = carryOver(prev, buildDocument({ days: DAYS.slice(0, 1), places: [], restaurants: [] }));
  assert.deepEqual(next.neighborhoods, prev.neighborhoods);
  assert.deepEqual(next.planning, planning);
  assert.equal(next.itinerary.length, 1);
});

test("stay search settings survive storage and itinerary edits alongside nightly rates", () => {
  const staySearch = { adults: 4, rooms: 2, budget: "mid", start_date: "2027-03-10", nights: 4 };
  const neighborhoods = [{ label: "Chiado", description: "Central", hotels: [{ name: "Hotel", description: "Quiet", booking_url: "", nightly_gbp: 120 }] }];
  const prev = normalizeDocument({ neighborhoods, stay_search: staySearch });
  const next = carryOver(prev, buildDocument({ days: DAYS, places: [], restaurants: [] }));
  assert.deepEqual(next.stay_search, staySearch);
  assert.deepEqual(next.neighborhoods, neighborhoods);
  assert.equal(normalizeDocument({ neighborhoods }).stay_search, undefined);
});

test("itineraryFromMarkdown handles inline '**Morning:** text' and CRLF line endings", () => {
  const md = "### Day 1: Alfama\r\n**Morning:** Tram 28 to Graça\r\n- Miradouro da Senhora do Monte\r\n**Evening:**\r\n- Fado at Tasca do Chico\r\n";
  assert.deepEqual(itineraryFromMarkdown(md), [
    { number: 1, title: "Alfama", bullets: [
      { time: "Morning", items: ["Tram 28 to Graça", "Miradouro da Senhora do Monte"] },
      { time: "Evening", items: ["Fado at Tasca do Chico"] },
    ] },
  ]);
});

test("normalizeDocument drops malformed days and restaurant rows instead of crashing the UI", () => {
  const doc = normalizeDocument({
    itinerary: [{ number: 1, title: "Ok", bullets: [{ time: "Morning", items: ["a", 5, ""] }] }, { number: 2, title: "No bullets" }, "junk", { title: "no number", bullets: [] }],
    restaurants: [["A", "x", "y"], { name: "obj" }, "str", [1, 2]],
    places: [{ name: "P", category: "restaurant", lat: 1, lng: 2 }, { lat: 3 }, null],
  });
  assert.deepEqual(doc.itinerary, [
    { number: 1, title: "Ok", bullets: [{ time: "Morning", items: ["a"] }] },
    { number: 2, title: "No bullets", bullets: [] },
  ]);
  assert.deepEqual(doc.restaurants, [["A", "x", "y"], ["1", "2"]]);
  assert.equal(doc.places.length, 1);
  assert.equal(doc.places[0].description, "");
});

test("normalizeDocument flattens a dict-shaped document_markdown (old LLM bug)", () => {
  const doc = normalizeDocument({ document_markdown: { "## 2-Day Itinerary": "### Day 1: Belém\n**Morning:**\n- Pastéis" } });
  assert.match(doc.document_markdown, /### Day 1: Belém/);
  assert.equal(doc.itinerary[0].title, "Belém");
});

test("normalizeDocument recovers restaurants from the markdown table when the array is empty", () => {
  const md = "## Vegetarian Restaurants\n| Restaurant | Area | Must-Try |\n|---|---|---|\n| Ao 26 | Chiado | Tofu |\n\n## 1-Day Itinerary\n";
  assert.deepEqual(normalizeDocument({ document_markdown: md }).restaurants, [["Ao 26", "Chiado", "Tofu"]]);
});
