import assert from "node:assert/strict";
import test from "node:test";

import {
  categoryColor,
  categoryTotals,
  dayBreakdown,
  dayTotal,
  formatCombined,
  formatMoney,
  mergeEstimate,
  parseDayIn,
  parseEstimate,
  toGbp,
  tripTotals,
} from "./budget-math.ts";
import type { BudgetDay } from "./types.ts";

const day = (n: number, estimated: number, extra: Partial<BudgetDay> = {}): BudgetDay => ({
  number: n,
  title: `Day ${n}`,
  estimated,
  breakdown: [
    { label: "Food", amount: estimated / 2 },
    { label: "Activities", amount: estimated / 2 },
  ],
  override: null,
  items: [],
  ...extra,
});

test("dayTotal: override replaces estimate, items add on top", () => {
  assert.equal(dayTotal(day(1, 100)), 100);
  assert.equal(dayTotal(day(1, 100, { override: 60 })), 60);
  assert.equal(dayTotal(day(1, 100, { override: 0 })), 0);
  assert.equal(dayTotal(day(1, 100, { items: [{ name: "Ticket", amount: 25 }, { name: "Taxi", amount: 5 }] })), 130);
  assert.equal(dayTotal(day(1, 100, { override: 50, items: [{ name: "Ticket", amount: 25 }] })), 75);
});

test("tripTotals sums effective totals", () => {
  const t = tripTotals([day(1, 100), day(2, 200, { override: 50 }), day(3, 80, { items: [{ name: "x", amount: 20 }] })]);
  assert.equal(t.total, 250);
  assert.equal(t.estimated, 380);
  assert.equal(t.maxDay, 100);
  assert.equal(t.days, 3);
  assert.ok(Math.abs(t.perDay - 250 / 3) < 1e-9);
  assert.deepEqual(tripTotals([]), { total: 0, estimated: 0, perDay: 0, maxDay: 0, days: 0 });
});

test("dayBreakdown scales to override and adds extras", () => {
  const lines = dayBreakdown(day(1, 100, { override: 200, items: [{ name: "x", amount: 30 }] }));
  assert.deepEqual(lines, [
    { label: "Food", amount: 100 },
    { label: "Activities", amount: 100 },
    { label: "Extras", amount: 30 },
  ]);
  assert.deepEqual(dayBreakdown(day(1, 40, { breakdown: [] })), [{ label: "Estimate", amount: 40 }]);
});

test("categoryTotals aggregates and sorts", () => {
  const c = categoryTotals([day(1, 100), day(2, 60, { breakdown: [{ label: "Food", amount: 60 }] })]);
  assert.deepEqual(c, [
    { label: "Food", amount: 110 },
    { label: "Activities", amount: 50 },
  ]);
});

test("GBP conversion and formatting", () => {
  assert.equal(toGbp(1000, 0.005), 5);
  assert.equal(formatMoney(1234.4, "EUR"), "€1,234");
  assert.equal(formatMoney(12000, "JPY"), "JP¥12,000");
  assert.equal(formatMoney(5, "ZZZ").includes("5"), true);
  assert.equal(formatCombined(100, "EUR", 0.85), "€100 (£85)");
  assert.equal(formatCombined(100, "GBP", 1), "£100");
  assert.equal(formatCombined(100, "EUR", 1, false), "€100");
});

test("categoryColor is stable and uses fixed colours for known labels", () => {
  assert.equal(categoryColor("Food"), "var(--color-amber-600)");
  assert.equal(categoryColor("Coffee & snacks"), categoryColor("coffee & snacks"));
});

test("parseDayIn validates numbers and items", () => {
  assert.deepEqual(parseDayIn({ override: null, items: [] }), { override: null, items: [] });
  assert.deepEqual(parseDayIn({ override: 12.345, items: [{ name: "  Tram  ", amount: 3 }] }), {
    override: 12.35,
    items: [{ name: "Tram", amount: 3 }],
  });
  assert.equal(typeof parseDayIn({ override: -1, items: [] }), "string");
  assert.equal(typeof parseDayIn({ override: "12", items: [] }), "string");
  assert.equal(typeof parseDayIn({ override: Number.NaN }), "string");
  assert.equal(typeof parseDayIn({ items: [{ name: "", amount: 1 }] }), "string");
  assert.equal(typeof parseDayIn({ items: [{ name: "x", amount: Infinity }] }), "string");
  assert.equal(typeof parseDayIn({ items: "nope" }), "string");
  assert.equal(typeof parseDayIn(null), "string");
});

test("parseEstimate sums lines per day and fills missing days", () => {
  const raw = `Sure! {"currency":"jpy","lines":[
    {"day":1,"label":"Food","amount":4000},{"day":1,"label":"Activities","amount":2000},
    {"day":2,"label":"Food","amount":3000},{"day":2,"label":"Food","amount":500},
    {"day":9,"label":"Food","amount":1},{"day":2,"label":"","amount":1},{"day":2,"label":"Misc","amount":-5}]}`;
  const e = parseEstimate(raw, 3);
  assert.equal(e.currency, "JPY");
  assert.equal(e.days.length, 3);
  assert.deepEqual(e.days[0], { number: 1, estimated: 6000, breakdown: [{ label: "Food", amount: 4000 }, { label: "Activities", amount: 2000 }] });
  assert.deepEqual(e.days[1], { number: 2, estimated: 3500, breakdown: [{ label: "Food", amount: 3500 }] });
  assert.equal(e.days[2].estimated, 4750);
  assert.throws(() => parseEstimate("not json", 2));
  assert.throws(() => parseEstimate(`{"currency":"EUR","lines":[]}`, 2));
  assert.throws(() => parseEstimate(`{"lines":[{"day":1,"label":"Food","amount":1}]}`, 2));
});

test("mergeEstimate keeps overrides and items by day number", () => {
  const merged = mergeEstimate(
    { currency: "EUR", days: [{ number: 1, estimated: 90, breakdown: [] }, { number: 2, estimated: 70, breakdown: [] }] },
    [day(1, 10, { override: 55, items: [{ name: "Museum", amount: 12 }] })],
    ["Old town"],
  );
  assert.equal(merged[0].title, "Old town");
  assert.equal(merged[0].estimated, 90);
  assert.equal(merged[0].override, 55);
  assert.deepEqual(merged[0].items, [{ name: "Museum", amount: 12 }]);
  assert.equal(merged[1].title, "Day 2");
  assert.equal(merged[1].override, null);
});
