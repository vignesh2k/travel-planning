import type { Budget, BudgetBreakdownLine, BudgetDay, BudgetDayIn, BudgetItem } from "./types";

/** What the budget API returns: the stored row plus whether the GBP rate is trustworthy. */
export type BudgetView = Budget & { fx_ok: boolean };

/** One day's spend: the owner's override replaces the estimate; custom items always add on top. */
export function dayTotal(day: Pick<BudgetDay, "estimated" | "override" | "items">): number {
  const base = day.override ?? day.estimated;
  return base + day.items.reduce((sum, it) => sum + it.amount, 0);
}

export interface TripTotals {
  /** Sum of every day's effective total. */
  total: number;
  /** Sum of the model's estimates only (no overrides or items). */
  estimated: number;
  perDay: number;
  /** Largest single day — used to scale per-day bars. */
  maxDay: number;
  days: number;
}

export function tripTotals(days: BudgetDay[]): TripTotals {
  const totals = days.map(dayTotal);
  const total = totals.reduce((a, b) => a + b, 0);
  return {
    total,
    estimated: days.reduce((a, d) => a + d.estimated, 0),
    perDay: days.length ? total / days.length : 0,
    maxDay: totals.reduce((a, b) => Math.max(a, b), 0),
    days: days.length,
  };
}

/**
 * Spend by category across the trip. Breakdown lines are scaled when a day is overridden
 * (so the bar still sums to the override); custom items go under "Extras".
 */
export function categoryTotals(days: BudgetDay[]): BudgetBreakdownLine[] {
  const map = new Map<string, number>();
  const add = (label: string, amount: number) => map.set(label, (map.get(label) ?? 0) + amount);
  for (const d of days) {
    for (const line of dayBreakdown(d)) add(line.label, line.amount);
  }
  return [...map].map(([label, amount]) => ({ label, amount })).filter((l) => l.amount > 0).sort((a, b) => b.amount - a.amount);
}

/** A day's breakdown lines, scaled to the override when there is one, plus an "Extras" line for custom items. */
export function dayBreakdown(day: BudgetDay): BudgetBreakdownLine[] {
  const lines = day.breakdown ?? [];
  const sum = lines.reduce((a, l) => a + l.amount, 0);
  const base = day.override ?? day.estimated;
  let out: BudgetBreakdownLine[];
  if (!lines.length || sum <= 0) out = base > 0 ? [{ label: day.override != null ? "Your estimate" : "Estimate", amount: base }] : [];
  else if (day.override == null || day.override === sum) out = lines.map((l) => ({ ...l }));
  else out = lines.map((l) => ({ label: l.label, amount: (l.amount / sum) * day.override! }));
  const extras = day.items.reduce((a, it) => a + it.amount, 0);
  if (extras > 0) out.push({ label: EXTRAS_LABEL, amount: extras });
  return out;
}

export const EXTRAS_LABEL = "Extras";

export function toGbp(local: number, rate: number): number {
  return local * rate;
}

/** Whole-unit local currency, e.g. "¥12,000" or "€85". Falls back to "1,234 XYZ" for unknown codes. */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(amount);
  } catch {
    return `${Math.round(amount).toLocaleString("en-GB")} ${currency}`;
  }
}

export function formatGbp(amount: number): string {
  return formatMoney(amount, "GBP");
}

/** "€85 (£72)" — or just local when the currency is GBP or the rate is unknown. */
export function formatCombined(local: number, currency: string, rate: number, fxOk = true): string {
  if (currency.toUpperCase() === "GBP" || !fxOk) return formatMoney(local, currency);
  return `${formatMoney(local, currency)} (${formatGbp(toGbp(local, rate))})`;
}

/** Just the currency symbol for an input prefix, e.g. "¥". */
export function currencySymbol(currency: string): string {
  try {
    const part = new Intl.NumberFormat("en-GB", { style: "currency", currency }).formatToParts(0).find((p) => p.type === "currency");
    return part?.value ?? currency;
  } catch {
    return currency;
  }
}

const CATEGORY_COLORS: Record<string, string> = {
  food: "var(--color-amber-600)",
  activities: "var(--color-sage-500)",
  "local transport": "var(--color-ink-700)",
  transport: "var(--color-ink-700)",
  misc: "var(--color-ink-300)",
  extras: "var(--color-rose-500)",
};
const FALLBACK_COLORS = ["var(--color-amber-400)", "#7a9e86", "var(--color-ink-500)", "#d9a441", "var(--color-amber-700)", "#8c7a9e"];

/** Stable colour per category label (known labels get fixed colours; others hash into a small palette). */
export function categoryColor(label: string): string {
  const key = label.trim().toLowerCase();
  if (CATEGORY_COLORS[key]) return CATEGORY_COLORS[key];
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK_COLORS[h % FALLBACK_COLORS.length];
}

const MAX_AMOUNT = 1e9;
const MAX_ITEMS = 50;

const money = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MAX_AMOUNT ? Math.round(v * 100) / 100 : null;

/** Validate a PUT body. Returns the clean value or an error message. */
export function parseDayIn(body: unknown): BudgetDayIn | string {
  if (!body || typeof body !== "object") return "Expected a JSON object.";
  const b = body as { override?: unknown; items?: unknown };
  let override: number | null = null;
  if (b.override != null) {
    override = money(b.override);
    if (override == null) return "Override must be a number between 0 and 1,000,000,000.";
  }
  if (b.items != null && !Array.isArray(b.items)) return "Items must be a list.";
  const rawItems = (b.items as unknown[] | undefined) ?? [];
  if (rawItems.length > MAX_ITEMS) return `At most ${MAX_ITEMS} items per day.`;
  const items: BudgetItem[] = [];
  for (const raw of rawItems) {
    const it = raw as { name?: unknown; amount?: unknown } | null;
    const name = typeof it?.name === "string" ? it.name.trim().slice(0, 80) : "";
    const amount = money(it?.amount);
    if (!name) return "Every item needs a name.";
    if (amount == null) return `"${name}" needs an amount between 0 and 1,000,000,000.`;
    items.push({ name, amount });
  }
  return { override, items };
}

export interface EstimateDay {
  number: number;
  estimated: number;
  breakdown: BudgetBreakdownLine[];
}

export interface Estimate {
  currency: string;
  days: EstimateDay[];
}

/**
 * Parse the model's flat reply: {"currency":"JPY","lines":[{"day":1,"label":"Food","amount":4000},...]}.
 * Each day's `estimated` is the sum of its lines, so the breakdown always adds up. Missing days get
 * the average of the others so the result always has exactly `dayCount` days.
 */
export function parseEstimate(raw: string, dayCount: number): Estimate {
  let obj: { currency?: unknown; lines?: unknown };
  try {
    obj = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  } catch {
    throw new Error("The budget estimate came back garbled. Please try again.");
  }
  const currency = typeof obj.currency === "string" && /^[A-Za-z]{3}$/.test(obj.currency.trim()) ? obj.currency.trim().toUpperCase() : null;
  if (!currency) throw new Error("The budget estimate had no currency. Please try again.");

  const byDay = new Map<number, Map<string, number>>();
  for (const l of Array.isArray(obj.lines) ? obj.lines : []) {
    const line = l as { day?: unknown; label?: unknown; amount?: unknown };
    const day = typeof line.day === "number" ? Math.round(line.day) : Number.parseInt(String(line.day), 10);
    const label = typeof line.label === "string" ? line.label.trim().slice(0, 40) : "";
    const amount = typeof line.amount === "number" ? line.amount : Number(line.amount);
    if (!Number.isInteger(day) || day < 1 || day > dayCount || !label || !Number.isFinite(amount) || amount < 0) continue;
    const lines = byDay.get(day) ?? new Map<string, number>();
    lines.set(label, (lines.get(label) ?? 0) + Math.round(amount));
    byDay.set(day, lines);
  }
  if (!byDay.size) throw new Error("The budget estimate was empty. Please try again.");

  const known = [...byDay.values()].map((m) => [...m.values()].reduce((a, b) => a + b, 0));
  const avg = Math.round(known.reduce((a, b) => a + b, 0) / known.length);
  const days: EstimateDay[] = [];
  for (let n = 1; n <= dayCount; n++) {
    const lines = byDay.get(n);
    if (!lines) {
      days.push({ number: n, estimated: avg, breakdown: [{ label: "Misc", amount: avg }] });
      continue;
    }
    const breakdown = [...lines].map(([label, amount]) => ({ label, amount }));
    days.push({ number: n, estimated: breakdown.reduce((a, l) => a + l.amount, 0), breakdown });
  }
  return { currency, days };
}

/** Combine a fresh estimate with the previous budget, keeping the owner's overrides and custom items per day number. */
export function mergeEstimate(estimate: Estimate, prior: BudgetDay[], titles: string[]): BudgetDay[] {
  const priorBy = new Map(prior.map((d) => [d.number, d]));
  return estimate.days.map((d) => {
    const p = priorBy.get(d.number);
    return {
      number: d.number,
      title: titles[d.number - 1] || p?.title || `Day ${d.number}`,
      estimated: d.estimated,
      breakdown: d.breakdown,
      override: p?.override ?? null,
      items: p?.items ?? [],
    };
  });
}
