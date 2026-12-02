import type { StayPreferences, StaySearch } from "./types";

export const MAX_STAY_ADULTS = 10;
const MAX_STAY_NIGHTS = 60;
export const DEFAULT_STAY_PREFERENCES: StayPreferences = { adults: 2, rooms: 1, budget: "any" };

export const STAY_BUDGETS = {
  any: { symbol: "Any", label: "Any budget" },
  cheap: { symbol: "£", label: "Budget" },
  mid: { symbol: "££", label: "Mid-range" },
  premium: { symbol: "£££", label: "Premium" },
} satisfies Record<StayPreferences["budget"], { symbol: string; label: string }>;

const isCount = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max;

function isBudget(value: unknown): value is StayPreferences["budget"] {
  return typeof value === "string" && Object.hasOwn(STAY_BUDGETS, value);
}

export function parseStayPreferences(raw: unknown): { preferences: StayPreferences } | { error: string } {
  const { adults = DEFAULT_STAY_PREFERENCES.adults, rooms = DEFAULT_STAY_PREFERENCES.rooms, budget = DEFAULT_STAY_PREFERENCES.budget } =
    (raw ?? {}) as Partial<Record<keyof StayPreferences, unknown>>;
  if (!isCount(adults, MAX_STAY_ADULTS)) return { error: `Adults must be a whole number from 1 to ${MAX_STAY_ADULTS}.` };
  if (!isCount(rooms, adults)) return { error: `Rooms must be a whole number from 1 to ${adults}.` };
  if (!isBudget(budget)) return { error: "Choose a valid stay budget." };
  return { preferences: { adults, rooms, budget } };
}

export function normalizeStaySearch(raw: unknown): StaySearch | undefined {
  if (!raw || typeof raw !== "object") return;
  const { adults, rooms, budget, start_date, nights } = raw as Record<string, unknown>;
  if (!isCount(adults, MAX_STAY_ADULTS) || !isCount(rooms, adults) || !isBudget(budget) || !isCount(nights, MAX_STAY_NIGHTS)) return;
  if (start_date !== null && (typeof start_date !== "string" || !addDays(start_date, nights))) return;
  return { adults, rooms, budget, start_date, nights };
}

export function stayNights(days: number): number {
  return Number.isFinite(days) ? Math.min(MAX_STAY_NIGHTS, Math.max(1, Math.round(days))) : 1;
}

/** Add days in UTC so check-out and labels agree across time zones. */
export function addDays(iso: string, days: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function nightlyRateGbp(value: unknown): number | null {
  return typeof value === "number" && value >= 1 && value <= 100_000 ? Math.round(value) : null;
}

export function stayTotalGbp(rate: unknown, stay: Pick<StaySearch, "rooms" | "nights">): number | null {
  const nightly = nightlyRateGbp(rate);
  return nightly === null ? null : nightly * stay.rooms * stay.nights;
}
