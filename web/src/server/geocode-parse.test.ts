import assert from "node:assert/strict";
import test from "node:test";

import { parseGoogle, parsePhoton } from "./geocode-parse.ts";

test("parseGoogle returns coords on OK, null on ZERO_RESULTS, 'retry' on denial", () => {
  assert.deepEqual(parseGoogle({ status: "OK", results: [{ geometry: { location: { lat: 1, lng: 2 } } }] }), { lat: 1, lng: 2 });
  assert.equal(parseGoogle({ status: "ZERO_RESULTS", results: [] }), null);
  assert.equal(parseGoogle({ status: "REQUEST_DENIED" }), "unavailable");
});

test("parsePhoton reads GeoJSON [lng, lat] order", () => {
  assert.deepEqual(parsePhoton({ features: [{ geometry: { coordinates: [-8.61, 41.14] } }] }), { lat: 41.14, lng: -8.61 });
  assert.equal(parsePhoton({ features: [] }), null);
  assert.equal(parsePhoton({}), null);
});
