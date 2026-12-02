import type { Category, ItineraryBulletGroup, ItineraryDay, Place } from "@/lib/types";

export interface LineSplitter {
  (chunk: string): string[];
  /** Whatever is buffered after the last newline. */
  flush(): string;
}

/** Buffers streamed text and returns only complete lines. */
export function createLineSplitter(): LineSplitter {
  let buffer = "";
  const split = ((chunk: string) => {
    buffer += chunk;
    const parts = buffer.split("\n");
    buffer = parts.pop() ?? "";
    return parts.map((p) => p.trim()).filter(Boolean);
  }) as LineSplitter;
  split.flush = () => {
    const rest = buffer.trim();
    buffer = "";
    return rest;
  };
  return split;
}

export type ModelLine =
  | { kind: "day"; day: ItineraryDay }
  | { kind: "place"; place: Place }
  | { kind: "restaurant"; row: string[] }
  | { kind: "status"; message: string };

const CATEGORY_ALIASES: Record<string, Category> = {
  neighbourhood: "neighbourhood",
  neighborhood: "neighbourhood",
  area: "neighbourhood",
  district: "neighbourhood",
  restaurant: "restaurant",
  cafe: "restaurant",
  bar: "restaurant",
  food: "restaurant",
  photography_spot: "photography_spot",
  hiking: "photography_spot",
  nature: "photography_spot",
  viewpoint: "photography_spot",
  landmark: "photography_spot",
  logistics: "logistics",
};

const TIMES = new Set<ItineraryBulletGroup["time"]>(["Morning", "Afternoon", "Evening"]);

// Web search adds markdown citations like "[site.com](https://…)" — drop them.
const CITATION = /\s*\(?\[[^\]]*\]\(https?:\/\/[^)\s]*\)\)?/g;

const str = (v: unknown): string => (typeof v === "string" ? v.replace(CITATION, "").trim() : "");

/** Parse one line of planner output. Anything malformed returns null and is skipped. */
export function parseModelLine(line: string): ModelLine | null {
  const trimmed = line.trim().replace(/,$/, "");
  if (!trimmed.startsWith("{")) return null;
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;

  switch (obj.kind) {
    case "status": {
      const message = str(obj.message);
      return message ? { kind: "status", message } : null;
    }
    case "place": {
      const name = str(obj.name);
      if (!name) return null;
      const category = CATEGORY_ALIASES[str(obj.category).toLowerCase()] ?? "logistics";
      const place: Place = { name, category, description: str(obj.description), lat: null, lng: null };
      const day = Number(obj.day);
      if (Number.isInteger(day) && day > 0) place.day = day;
      return { kind: "place", place };
    }
    case "restaurant": {
      const name = str(obj.name);
      if (!name) return null;
      const row = [name, str(obj.area), str(obj.must_try)];
      const why = str(obj.why);
      if (why) row.push(why);
      return { kind: "restaurant", row };
    }
    case "day": {
      const number = Number(obj.number);
      if (!Number.isInteger(number) || number < 1) return null;
      const items = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
      const bullets: ItineraryBulletGroup[] = [];
      if (Array.isArray(obj.bullets)) {
        // Nested format: {"bullets":[{"time":"Morning","items":[…]}]}
        for (const g of obj.bullets as Record<string, unknown>[]) {
          const time = str(g?.time) as ItineraryBulletGroup["time"];
          const list = items(g?.items);
          if (TIMES.has(time) && list.length) bullets.push({ time, items: list });
        }
      } else {
        // Flat format (what the planner is prompted for): {"morning":[…],"afternoon":[…],"evening":[…]}
        for (const time of TIMES) {
          const list = items(obj[time.toLowerCase()]);
          if (list.length) bullets.push({ time, items: list });
        }
      }
      if (!bullets.length) return null;
      return { kind: "day", day: { number, title: str(obj.title) || `Day ${number}`, bullets } };
    }
    default:
      return null;
  }
}
