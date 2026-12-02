import type { ItineraryBulletGroup, ItineraryDay, Place, TripDocument } from "@/lib/types";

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
  const blocks = md.split(/\n?(?=^### Day \d+:)/m).filter((b) => /^### Day \d+:/.test(b));
  for (const block of blocks) {
    const [header, ...lines] = block.split("\n");
    const m = header.match(/^### Day (\d+):\s*(.*)$/);
    if (!m) continue;
    const bullets: ItineraryBulletGroup[] = [];
    let current: ItineraryBulletGroup | null = null;
    for (const raw of lines) {
      const line = raw.trim();
      const t = line.match(/^\*\*(Morning|Afternoon|Evening):?\*\*:?$/);
      if (t) {
        current = { time: t[1] as ItineraryBulletGroup["time"], items: [] };
        bullets.push(current);
      } else if (current && /^[-*]\s+/.test(line)) {
        current.items.push(line.replace(/^[-*]\s+/, ""));
      }
    }
    days.push({ number: Number(m[1]), title: m[2].trim(), bullets: bullets.filter((b) => b.items.length) });
  }
  return days;
}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Make any stored document (old or new) safe to render. */
export function normalizeDocument(raw: unknown): TripDocument {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const markdown = typeof o.document_markdown === "string" ? o.document_markdown : "";
  let itinerary = arr<ItineraryDay>(o.itinerary);
  if (!itinerary.length && markdown) itinerary = itineraryFromMarkdown(markdown);
  const doc: TripDocument = {
    document_markdown: markdown,
    places: arr(o.places),
    neighborhoods: arr(o.neighborhoods),
    restaurants: arr(o.restaurants),
    itinerary,
  };
  if (o.planning && typeof o.planning === "object") doc.planning = o.planning as TripDocument["planning"];
  return doc;
}

/** After an edit, keep the parts of the old document the editor doesn't touch. */
export function carryOver(prev: TripDocument, next: TripDocument): TripDocument {
  const out: TripDocument = { ...next, neighborhoods: prev.neighborhoods };
  if (prev.planning) out.planning = prev.planning;
  return out;
}
