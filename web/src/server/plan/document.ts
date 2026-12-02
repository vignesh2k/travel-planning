import type { ItineraryBulletGroup, ItineraryDay, Place, TripDocument } from "@/lib/types";

import { normalizeStaySearch } from "../../lib/stay.ts";

/** Assemble the stored document. Markdown is kept in the legacy format for old consumers. */
export function buildDocument(input: { days: ItineraryDay[]; places: Place[]; restaurants: string[][] }): TripDocument {
  const days = [...input.days].sort((a, b) => a.number - b.number);
  const parts: string[] = [];
  if (input.restaurants.length) {
    parts.push("## Vegetarian Restaurants", "| Restaurant | Area | Must-Try |", "|---|---|---|");
    for (const r of input.restaurants) parts.push(`| ${r.map((c) => c.replace(/\|/g, "/")).join(" | ")} |`);
    parts.push("");
  }
  parts.push(`## ${days.length}-Day Itinerary`, "");
  for (const d of days) {
    parts.push(`### Day ${d.number}: ${d.title}`);
    for (const g of d.bullets) {
      parts.push(`**${g.time}:**`, ...g.items.map((i) => `- ${i}`));
    }
    parts.push("");
  }
  return {
    document_markdown: parts.join("\n").trim(),
    places: input.places,
    neighborhoods: [],
    restaurants: input.restaurants,
    itinerary: days,
  };
}

export function itineraryFromMarkdown(md: string): ItineraryDay[] {
  const days: ItineraryDay[] = [];
  const text = md.replace(/\r\n?/g, "\n");
  const blocks = text.split(/\n?(?=^### Day \d+:)/m).filter((b) => /^### Day \d+:/.test(b));
  for (const block of blocks) {
    const [header, ...lines] = block.split("\n");
    const m = header.match(/^### Day (\d+):\s*(.*)$/);
    if (!m) continue;
    const bullets: ItineraryBulletGroup[] = [];
    let current: ItineraryBulletGroup | null = null;
    for (const raw of lines) {
      const line = raw.trim();
      // "**Morning:**", "**Morning**:" and "**Morning:** first item on the same line"
      const t = line.match(/^\*\*(Morning|Afternoon|Evening):?\*\*:?\s*(.*)$/);
      if (t) {
        current = { time: t[1] as ItineraryBulletGroup["time"], items: [] };
        bullets.push(current);
        if (t[2]) current.items.push(t[2].trim());
      } else if (current && /^[-*]\s+/.test(line)) {
        current.items.push(line.replace(/^[-*]\s+/, ""));
      }
    }
    days.push({ number: Number(m[1]), title: m[2].trim(), bullets: bullets.filter((b) => b.items.length) });
  }
  return days;
}

/** Rows of the "| Restaurant | Area | Must-Try |" table in legacy markdown. */
export function restaurantsFromMarkdown(md: string): string[][] {
  const section = md.replace(/\r\n?/g, "\n").split(/(?=^## )/m).find((s) => /^##\s+.*Restaurants/i.test(s)) ?? "";
  return section
    .split("\n")
    .filter((l) => l.trim().startsWith("|"))
    .map((l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()))
    .filter((cells) => cells[0] && !/^-+$/.test(cells[0]) && cells[0].toLowerCase() !== "restaurant");
}

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const TIMES = new Set(["Morning", "Afternoon", "Evening"]);
const CATEGORIES = new Set<Place["category"]>(["neighbourhood", "restaurant", "photography_spot", "logistics"]);

function cleanDay(v: unknown): ItineraryDay | null {
  if (!isObj(v)) return null;
  const number = Number(v.number);
  if (!Number.isInteger(number) || number < 1) return null;
  const bullets = arr(v.bullets).flatMap((g): ItineraryBulletGroup[] => {
    if (!isObj(g) || !TIMES.has(String(g.time))) return [];
    const items = arr(g.items).filter((i): i is string => typeof i === "string" && i.trim() !== "");
    return [{ time: g.time as ItineraryBulletGroup["time"], items }];
  });
  return { number, title: typeof v.title === "string" ? v.title : `Day ${number}`, bullets };
}

function cleanPlace(v: unknown): Place | null {
  if (!isObj(v) || typeof v.name !== "string" || !v.name.trim()) return null;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
  const place: Place = {
    name: v.name,
    category: CATEGORIES.has(v.category as Place["category"]) ? (v.category as Place["category"]) : "logistics",
    description: typeof v.description === "string" ? v.description : "",
    lat: num(v.lat),
    lng: num(v.lng),
  };
  if (Number.isInteger(v.day) && (v.day as number) > 0) place.day = v.day as number;
  return place;
}

function flattenMarkdown(v: unknown): string {
  if (typeof v === "string") return v;
  // Older LLM output sometimes stored the document as { "## Section": "body" }.
  if (isObj(v)) return Object.entries(v).map(([k, body]) => `${k.startsWith("#") ? k : `## ${k}`}\n${typeof body === "string" ? body : ""}`).join("\n\n");
  return "";
}

/** Make any stored document (old or new) safe to render. */
export function normalizeDocument(raw: unknown): TripDocument {
  const o = isObj(raw) ? raw : {};
  const markdown = flattenMarkdown(o.document_markdown);
  let itinerary = arr(o.itinerary).map(cleanDay).filter((d): d is ItineraryDay => d !== null);
  if (!itinerary.length && markdown) itinerary = itineraryFromMarkdown(markdown);
  let restaurants = arr(o.restaurants)
    .filter((r): r is unknown[] => Array.isArray(r) && r.length > 0)
    .map((r) => r.map((c) => (c == null ? "" : String(c))));
  if (!restaurants.length && markdown) restaurants = restaurantsFromMarkdown(markdown);
  const doc: TripDocument = {
    document_markdown: markdown,
    places: arr(o.places).map(cleanPlace).filter((p): p is Place => p !== null),
    neighborhoods: arr(o.neighborhoods).filter(isObj) as unknown as TripDocument["neighborhoods"],
    restaurants,
    itinerary,
  };
  if (isObj(o.planning)) doc.planning = o.planning as unknown as TripDocument["planning"];
  const staySearch = normalizeStaySearch(o.stay_search);
  if (staySearch) doc.stay_search = staySearch;
  return doc;
}

/** After an edit, keep the parts of the old document the editor doesn't touch. */
export function carryOver(prev: TripDocument, next: TripDocument): TripDocument {
  const out: TripDocument = { ...next, neighborhoods: prev.neighborhoods };
  if (prev.stay_search) out.stay_search = prev.stay_search;
  if (prev.planning) out.planning = prev.planning;
  return out;
}
