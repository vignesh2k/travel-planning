import "server-only";

import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";

import type { ItineraryDay, Place, TripDocument } from "@/lib/types";

import { geocode } from "./geocode";
import { MODELS } from "./models";
import { parseModelLine } from "./ndjson";
import { openrouter } from "./openrouter";
import { buildDocument } from "./plan/document";
import { REFINE_SYSTEM } from "./plan/prompt";

function compact(doc: TripDocument): string {
  return JSON.stringify({
    days: doc.itinerary.map((d) => ({
      number: d.number,
      title: d.title,
      ...Object.fromEntries(d.bullets.map((b) => [b.time.toLowerCase(), b.items])),
    })),
    places: doc.places.map(({ name, category, description, day }) => ({ name, category, description, day })),
    restaurants: doc.restaurants.map(([name, area, must_try]) => ({ name, area, must_try })),
  });
}

/** Muse Spark rewrites the itinerary per the instruction; unchanged places keep their coordinates. */
export async function refineTrip(
  doc: TripDocument,
  destination: string,
  instruction: string,
  signal: AbortSignal,
): Promise<{ document: TripDocument; summary: string }> {
  const res = await openrouter().chat.completions.create(
    {
      model: MODELS.planner,
      max_tokens: 16000,
      response_format: { type: "json_object" },
      reasoning: { effort: "low", exclude: true },
      messages: [
        { role: "system", content: REFINE_SYSTEM },
        { role: "user", content: `Trip: ${destination}\nCurrent plan JSON:\n${compact(doc)}\n\nInstruction: ${instruction.slice(0, 1000)}` },
      ],
    } as ChatCompletionCreateParamsNonStreaming,
    { signal },
  );
  const raw = res.choices[0]?.message?.content ?? "";
  let obj: { summary?: unknown; days?: unknown[]; places?: unknown[]; restaurants?: unknown[] };
  try {
    obj = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  } catch {
    throw new Error("The edit came back garbled. Please try again.");
  }

  const days: ItineraryDay[] = [];
  for (const d of obj.days ?? []) {
    const parsed = parseModelLine(JSON.stringify({ ...(d as object), kind: "day" }));
    if (parsed?.kind === "day") days.push(parsed.day);
  }
  if (!days.length) throw new Error("The edit didn't include an itinerary. Please try again.");

  const known = new Map(doc.places.map((p) => [p.name.toLowerCase(), p]));
  const placeLines = (obj.places ?? [])
    .map((p) => parseModelLine(JSON.stringify({ ...(p as object), kind: "place" })))
    .flatMap((p) => (p?.kind === "place" ? [p.place] : []))
    .slice(0, 14);
  const places: Place[] = await Promise.all(
    placeLines.map(async (p) => {
      const prev = known.get(p.name.toLowerCase());
      if (prev?.lat != null) return { ...p, lat: prev.lat, lng: prev.lng };
      const c = await geocode(p.name);
      return { ...p, lat: c?.lat ?? null, lng: c?.lng ?? null };
    }),
  );
  const restaurants = (obj.restaurants ?? [])
    .map((r) => parseModelLine(JSON.stringify({ ...(r as object), kind: "restaurant" })))
    .flatMap((r) => (r?.kind === "restaurant" ? [r.row] : []));

  const next = buildDocument({ days, places, restaurants: restaurants.length ? restaurants : doc.restaurants });
  if (doc.planning) next.planning = doc.planning;
  return { document: next, summary: typeof obj.summary === "string" ? obj.summary : "Updated your plan." };
}
