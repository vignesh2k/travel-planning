import assert from "node:assert/strict";
import test from "node:test";

import { safeNext } from "./safe-next.ts";

test("safeNext keeps same-site paths", () => {
  assert.equal(safeNext("/trip/abc?day=2"), "/trip/abc?day=2");
  assert.equal(safeNext(null), "/");
});

test("safeNext rejects anything that could leave the site", () => {
  for (const bad of ["@evil.com", "//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "/%2F%2Fevil.com", "/\t/evil.com"]) {
    assert.equal(safeNext(bad), "/", bad);
  }
});
