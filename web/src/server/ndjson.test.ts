import assert from "node:assert/strict";
import test from "node:test";

import { createLineSplitter, parseModelLine } from "./ndjson.ts";

test("splitter reassembles lines across chunk boundaries", () => {
  const split = createLineSplitter();
  const lines = [...split('{"a":'), ...split('1}\n{"b"'), ...split(':2}\n')];
  assert.deepEqual(lines, ['{"a":1}', '{"b":2}']);
  assert.equal(split.flush(), "");
});

test("splitter flush returns a trailing line without newline", () => {
  const split = createLineSplitter();
  split('{"x":1}\n{"y"');
  split(":2}");
  assert.equal(split.flush(), '{"y":2}');
});

test("parseModelLine ignores fences, blanks, prose and incomplete objects", () => {
  for (const line of ["```json", "", "not json", '{"kind":"day"}', "[1,2]"]) {
    assert.equal(parseModelLine(line), null, line);
  }
});

test("parseModelLine coerces invented place categories", () => {
  const out = parseModelLine('{"kind":"place","name":"X","category":"hiking","description":"d","day":1}');
  assert.deepEqual(out, {
    kind: "place",
    place: { name: "X", category: "photography_spot", description: "d", lat: null, lng: null, day: 1 },
  });
  const cafe = parseModelLine('{"kind":"place","name":"C","category":"cafe","description":""}');
  assert.equal(cafe?.kind === "place" && cafe.place.category, "restaurant");
  const weird = parseModelLine('{"kind":"place","name":"W","category":"spaceport"}');
  assert.equal(weird?.kind === "place" && weird.place.category, "logistics");
});

test("parseModelLine rejects a day without bullets", () => {
  assert.equal(parseModelLine('{"kind":"day","number":1,"title":"A"}'), null);
});

test("parseModelLine accepts a well-formed day and drops empty groups", () => {
  const out = parseModelLine(JSON.stringify({
    kind: "day", number: 2, title: "Alfama",
    bullets: [{ time: "Morning", items: ["Tram 28", ""] }, { time: "Night", items: ["x"] }, { time: "Evening", items: [] }],
  }));
  assert.deepEqual(out, {
    kind: "day",
    day: { number: 2, title: "Alfama", bullets: [{ time: "Morning", items: ["Tram 28"] }] },
  });
});

test("parseModelLine reads restaurant and status lines, tolerating a trailing comma", () => {
  assert.deepEqual(parseModelLine('{"kind":"restaurant","name":"Ao 26","area":"Chiado","must_try":"Tofu bowl"},'), {
    kind: "restaurant", row: ["Ao 26", "Chiado", "Tofu bowl"],
  });
  assert.deepEqual(parseModelLine('{"kind":"status","message":"Mapping Alfama"}'), {
    kind: "status", message: "Mapping Alfama",
  });
});

test("parseModelLine strips web-search citation links from text", () => {
  const out = parseModelLine(JSON.stringify({
    kind: "place", name: "Museu do Fado, Lisbon, Portugal", category: "logistics",
    description: "Sound archives from Amália to Mariza [ryo.co](https://ryo.co/en/a) ([x.com](https://x.com))",
  }));
  assert.equal(out?.kind === "place" && out.place.description, "Sound archives from Amália to Mariza");
  const day = parseModelLine(JSON.stringify({ kind: "day", number: 1, title: "A", bullets: [{ time: "Morning", items: ["Museu do Fado [ryo.co](https://ryo.co/x)"] }] }));
  assert.deepEqual(day?.kind === "day" && day.day.bullets[0].items, ["Museu do Fado"]);
});

test("parseModelLine accepts the flat day format", () => {
  const out = parseModelLine('{"kind":"day","number":1,"title":"Alfama","morning":["Tram 28"],"afternoon":[],"evening":["Fado at Tasca do Chico"]}');
  assert.deepEqual(out, {
    kind: "day",
    day: { number: 1, title: "Alfama", bullets: [{ time: "Morning", items: ["Tram 28"] }, { time: "Evening", items: ["Fado at Tasca do Chico"] }] },
  });
});

test("parseModelLine rejects a flat day with no items at all", () => {
  assert.equal(parseModelLine('{"kind":"day","number":1,"title":"A","morning":[]}'), null);
});

test("parseModelLine keeps the place's day number when given", () => {
  const out = parseModelLine('{"kind":"place","day":3,"name":"X","category":"restaurant","description":""}');
  assert.equal(out?.kind === "place" && out.place.day, 3);
});

test("parseModelLine keeps a restaurant's 'why' as a fourth column when present", () => {
  assert.deepEqual(parseModelLine('{"kind":"restaurant","name":"Ao 26","area":"Chiado","must_try":"Tofu","why":"Cheaper, same street"}'), {
    kind: "restaurant", row: ["Ao 26", "Chiado", "Tofu", "Cheaper, same street"],
  });
});
