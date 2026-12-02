import assert from "node:assert/strict";
import test from "node:test";

import { addDays } from "../lib/stay.ts";
import { bookingUrl } from "./booking.ts";

const params = (url: string) => new URL(url).searchParams;

test("bookingUrl searches hotel + city with dates and adults", () => {
  const url = bookingUrl("Hotel Tivoli Oriente", "Lisbon, Portugal", "2027-03-10", 4, 3);
  assert.ok(url.startsWith("https://www.booking.com/searchresults.html?"));
  const p = params(url);
  assert.equal(p.get("ss"), "Hotel Tivoli Oriente, Lisbon");
  assert.equal(p.get("checkin"), "2027-03-10");
  assert.equal(p.get("checkout"), "2027-03-14");
  assert.equal(p.get("group_adults"), "3");
  assert.equal(p.get("no_rooms"), "1");
  assert.equal(p.get("group_children"), "0");
});

test("bookingUrl omits dates when there is no (valid) start date", () => {
  for (const start of [null, "", "next week", "2027-02-30"]) {
    const p = params(bookingUrl("Ace Hotel", "Kyoto", start, 3, 2));
    assert.equal(p.get("checkin"), null);
    assert.equal(p.get("checkout"), null);
  }
});

test("bookingUrl prefills all requested rooms", () => {
  const p = params(bookingUrl("Hotel Tivoli Oriente", "Lisbon", "2027-03-10", 4, 4, 2));
  assert.equal(p.get("group_adults"), "4");
  assert.equal(p.get("no_rooms"), "2");
});

test("bookingUrl doesn't repeat the city and clamps adults", () => {
  const p = params(bookingUrl("The Hoxton Paris", "Paris, France", null, 2, 99));
  assert.equal(p.get("ss"), "The Hoxton Paris");
  assert.equal(p.get("group_adults"), "10");
  assert.equal(params(bookingUrl("X", "Rome", null, 2, 0)).get("group_adults"), "1");
  assert.equal(params(bookingUrl("X", "Rome", null, 2, Number.NaN)).get("group_adults"), "2");
});

test("bookingUrl encodes awkward names safely", () => {
  const url = bookingUrl("Hôtel & Spa #1", "Nice", null, 2, 2);
  assert.equal(params(url).get("ss"), "Hôtel & Spa #1, Nice");
  assert.ok(!url.includes(" "));
});

test("addDays crosses month and year boundaries", () => {
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("bad", 1), null);
});
