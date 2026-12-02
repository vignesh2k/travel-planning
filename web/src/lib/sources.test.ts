import assert from "node:assert/strict";
import test from "node:test";

import { reviewLinks } from "./sources.ts";

test("reviewLinks builds Google Maps and Tripadvisor search URLs scoped to the city", () => {
  const l = reviewLinks("Tasca do Chico", "Lisbon, Portugal");
  assert.equal(l.google, "https://www.google.com/maps/search/?api=1&query=Tasca%20do%20Chico%2C%20Lisbon");
  assert.equal(l.tripadvisor, "https://www.tripadvisor.com/Search?q=Tasca%20do%20Chico%20Lisbon");
});

test("reviewLinks doesn't repeat the city when the name already includes it", () => {
  const l = reviewLinks("Museu do Fado, Lisbon, Portugal", "Lisbon, Portugal");
  assert.equal(l.google, "https://www.google.com/maps/search/?api=1&query=Museu%20do%20Fado%2C%20Lisbon%2C%20Portugal");
  assert.equal(l.tripadvisor, "https://www.tripadvisor.com/Search?q=Museu%20do%20Fado%20Lisbon");
});
