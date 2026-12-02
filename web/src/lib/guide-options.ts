// Pure helpers + types for the printable PDF guide. No server/client imports so node:test can load it.

export const GUIDE_SECTIONS = ["food", "photos", "tips", "costs"] as const;
export type GuideSectionKey = (typeof GUIDE_SECTIONS)[number];
export type GuideSections = Record<GuideSectionKey, boolean>;

export const GUIDE_SECTION_META: Record<GuideSectionKey, { label: string; blurb: string }> = {
  food: { label: "Food spots", blurb: "Named places for each meal, with a dish and rough price" },
  photos: { label: "Photo spots", blurb: "Where to shoot and the best light" },
  tips: { label: "Day tips", blurb: "Only when a day needs prep: cash, layers, bookings" },
  costs: { label: "Estimated costs", blurb: "Lodging, food, activities and transport totals" },
};

export const GUIDE_STYLES = [
  { key: "editorial", label: "Editorial", blurb: "Big cover, a page per day, magazine type" },
  { key: "compact", label: "Compact", blurb: "Days run together, fewer pages to print" },
  { key: "classic", label: "Classic", blurb: "White paper, ruled tables, timeless" },
] as const;
export type GuideStyle = (typeof GUIDE_STYLES)[number]["key"];

export type GuideStageStatus = "pending" | "running" | "done" | "error";

/** Events streamed from POST /api/trips/[slug]/guide as NDJSON. */
export type GuideEvent =
  | { type: "stage"; key: string; label: string; status: GuideStageStatus; detail?: string }
  | { type: "done"; filename: string; pdf_base64: string }
  | { type: "error"; message: string };

export interface GuideScheduleItem {
  time: string;
  activity: string;
  note: string;
}
export interface GuideFoodSpot {
  name: string;
  area: string;
  meal: string;
  note: string;
}
export interface GuidePhotoSpot {
  location: string;
  when: string;
  what: string;
}
export interface GuideDay {
  number: number;
  label: string;
  title: string;
  intro: string;
  schedule: GuideScheduleItem[];
  food: GuideFoodSpot[];
  photos: GuidePhotoSpot[];
  tips: string[];
}
export interface GuideCostLine {
  name: "Lodging" | "Food" | "Activities" | "Transport";
  amount: number;
}
export interface GuideCosts {
  currency: string;
  lines: GuideCostLine[];
  total: number;
  note: string;
}
export interface GuidePlan {
  destination: string;
  subtitle: string;
  style: string;
  hotels: string[];
  days: GuideDay[];
  costs: GuideCosts | null;
  sections: GuideSections;
}

export function defaultGuideSections(isOwner: boolean): GuideSections {
  return { food: true, photos: true, tips: true, costs: isOwner };
}

/** Costs are owner-only: a viewer never sees (or can request) them. */
export function visibleGuideSections(isOwner: boolean): GuideSectionKey[] {
  return GUIDE_SECTIONS.filter((s) => isOwner || s !== "costs");
}

const isStyle = (v: unknown): v is GuideStyle => GUIDE_STYLES.some((s) => s.key === v);

/** Validate the POST body. Unknown/missing flags default on; costs are dropped for non-owners. */
export function parseGuideRequest(body: unknown, isOwner: boolean): { sections: GuideSections; style: GuideStyle } {
  const b = (body && typeof body === "object" ? body : {}) as { sections?: unknown; style?: unknown };
  const raw = (b.sections && typeof b.sections === "object" ? b.sections : {}) as Record<string, unknown>;
  const sections = Object.fromEntries(GUIDE_SECTIONS.map((k) => [k, raw[k] !== false])) as GuideSections;
  if (!isOwner) sections.costs = false;
  return { sections, style: isStyle(b.style) ? b.style : "editorial" };
}

export function sectionSummary(sections: GuideSections, isOwner = true): string {
  const on = visibleGuideSections(isOwner)
    .filter((k) => sections[k])
    .map((k) => GUIDE_SECTION_META[k].label.toLowerCase());
  const all = ["Timed schedule", ...on];
  if (all.length === 1) return all[0];
  return `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`;
}

function parseIsoDate(iso: string | null | undefined): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** "Day 2 · Tue 4 Mar" with a start date, else "Day 2". */
export function dayLabels(days: number, startDate: string | null | undefined): string[] {
  const start = parseIsoDate(startDate);
  return Array.from({ length: days }, (_, i) =>
    start ? `Day ${i + 1} · ${fmt(addDays(start, i), { weekday: "short", day: "numeric", month: "short" })}` : `Day ${i + 1}`,
  );
}

/** "3–6 March 2026 · 4 days", or "4 days · curated by Atlas" without dates. */
export function guideSubtitle(days: number, startDate: string | null | undefined): string {
  const n = `${days} day${days === 1 ? "" : "s"}`;
  const start = parseIsoDate(startDate);
  if (!start) return `${n} · curated by Atlas`;
  const end = addDays(start, Math.max(0, days - 1));
  const full = (d: Date) => fmt(d, { day: "numeric", month: "long", year: "numeric" });
  let range: string;
  if (days <= 1) range = full(start);
  else if (start.getUTCFullYear() !== end.getUTCFullYear()) range = `${full(start)} – ${full(end)}`;
  else if (start.getUTCMonth() !== end.getUTCMonth()) range = `${fmt(start, { day: "numeric", month: "long" })} – ${full(end)}`;
  else range = `${start.getUTCDate()}–${full(end)}`;
  return `${range} · ${n}`;
}

export function guideFilename(destination: string): string {
  const base = destination
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return `${base || "Atlas"}_travel_guide.pdf`;
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);

/** Coerce a model's JSON for one day into a safe GuideDay. Missing sections come back empty. */
export function normalizeGuideDay(raw: unknown, number: number, label: string, fallbackTitle: string): GuideDay {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const schedule = list(o.schedule, 14)
    .map((s) => {
      const r = (s ?? {}) as Record<string, unknown>;
      return { time: str(r.time, 12), activity: str(r.activity, 220), note: str(r.note, 200) };
    })
    .filter((s) => s.activity);
  const food = list(o.food_spots ?? o.food, 5)
    .map((s) => {
      const r = (s ?? {}) as Record<string, unknown>;
      return { name: str(r.name, 80), area: str(r.area, 60), meal: str(r.meal, 20), note: str(r.notes ?? r.note, 260) };
    })
    .filter((s) => s.name);
  const photos = list(o.photo_spots ?? o.photos, 4)
    .map((s) => {
      const r = (s ?? {}) as Record<string, unknown>;
      return { location: str(r.location ?? r.name, 90), when: str(r.best_time ?? r.when, 60), what: str(r.what, 220) };
    })
    .filter((s) => s.location);
  const tips = list(o.tips, 5)
    .map((t) => str(t, 220))
    .filter(Boolean);
  return {
    number,
    label,
    title: str(o.title, 70) || fallbackTitle,
    intro: str(o.intro, 320),
    schedule,
    food,
    photos,
    tips,
  };
}

const COST_KEYS = [
  ["lodging", "Lodging"],
  ["food", "Food"],
  ["activities", "Activities"],
  ["transport", "Transport"],
] as const;

/** Coerce the flat cost JSON ({currency, lodging, food, activities, transport, note}). Null if unusable. */
export function normalizeCosts(raw: unknown): GuideCosts | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const currency = str(o.currency, 8).toUpperCase();
  const lines: GuideCostLine[] = COST_KEYS.map(([k, name]) => {
    const n = typeof o[k] === "number" ? (o[k] as number) : Number(String(o[k] ?? "").replace(/[^0-9.]/g, ""));
    return { name, amount: Number.isFinite(n) && n > 0 ? Math.round(n) : 0 };
  });
  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  if (!/^[A-Z]{3}$/.test(currency) || total <= 0) return null;
  return { currency, lines, total, note: str(o.note, 240) };
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString("en-GB")}`;
  }
}

/** Run `fn` over items with at most `limit` in flight; results keep input order. */
export async function mapWithLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}
