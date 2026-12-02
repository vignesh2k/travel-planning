import "server-only";

import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";

import { addDays, nightlyRateGbp, STAY_BUDGETS } from "@/lib/stay";
import type { ItineraryDay, Neighborhood, StaySearch } from "@/lib/types";

import { bookingUrl } from "./booking";
import { MODELS } from "./models";
import { openrouter } from "./openrouter";

const SYSTEM = `You recommend where to stay for a trip. Reply with ONE JSON object and nothing else:
{"stays": [{"area": string, "area_why": string, "name": string, "about": string, "nightly_gbp": number or null}]}
Each element is ONE hotel (keep every element flat; no nested objects).
- Pick 2 to 4 distinct neighbourhoods that suit the itinerary (short names, e.g. "Alfama").
- For each neighbourhood give up to 4 specific, real, currently operating hotels that exist on Booking.com. Prioritise the requested stay budget relative to typical hotel prices in this destination over any conflicting travel style. With any budget, give a mix of price levels.
- "area_why": one sentence on why to base yourself in that neighbourhood for THIS itinerary (repeat the same sentence on every hotel of that area).
- "about": one short sentence on the hotel's character and who it suits.
- "nightly_gbp": a rough, whole-pound GBP estimate for one room for one night, averaged across the stay. Consider the dates or typical rates if dates are absent, and a room type that fits the party across the requested rooms. Use null when you cannot make a reasonable estimate. Never imply rates or availability were checked live.
- Use the hotel's official name only. No URLs, ratings or star counts. Keep price estimates in "nightly_gbp".`;

function itineraryText(days: ItineraryDay[]): string {
  return days
    .map((d) => `Day ${d.number}: ${d.title} — ${d.bullets.flatMap((b) => b.items).join("; ")}`)
    .join("\n")
    .slice(0, 6000);
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Groups flat hotel rows by neighbourhood (first-seen order) and attaches Booking links we build ourselves. */
export function groupStays(
  rows: unknown[],
  link: (hotel: string) => string,
): Neighborhood[] {
  const byArea = new Map<string, Neighborhood>();
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const area = str(o.area ?? o.neighborhood ?? o.neighbourhood, 60);
    const name = str(o.name ?? o.hotel, 100);
    if (!area || !name || seen.has(name.toLowerCase())) continue;
    const key = area.toLowerCase();
    let n = byArea.get(key);
    if (!n) {
      if (byArea.size >= 4) continue;
      n = { label: area, description: str(o.area_why, 240), hotels: [] };
      byArea.set(key, n);
    }
    if (!n.description) n.description = str(o.area_why, 240);
    if (n.hotels.length >= 4) continue;
    seen.add(name.toLowerCase());
    n.hotels.push({
      name,
      description: str(o.about ?? o.description, 240),
      booking_url: link(name),
      nightly_gbp: nightlyRateGbp(o.nightly_gbp),
    });
  }
  return [...byArea.values()].filter((n) => n.hotels.length > 0);
}

/** Muse Spark suggests neighbourhoods + named hotels; Booking.com links are built here, never by the model. */
export async function suggestHotels(
  input: { destination: string; stay: StaySearch; itinerary: ItineraryDay[]; style: string },
  signal: AbortSignal,
): Promise<Neighborhood[]> {
  const { adults, rooms, budget, start_date, nights } = input.stay;
  const checkout = start_date ? addDays(start_date, nights) : null;
  const res = await openrouter().chat.completions.create(
    {
      model: MODELS.planner,
      max_tokens: 8000,
      response_format: { type: "json_object" },
      reasoning: { effort: "low", exclude: true },
      messages: [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content: [
            `Destination: ${input.destination}`,
            `Stay: ${nights} night(s), ${adults} adult(s), ${rooms} room(s)`,
            checkout ? `Check-in: ${start_date}. Check-out: ${checkout}.` : "Dates: flexible",
            `Stay budget: ${STAY_BUDGETS[budget].label}`,
            input.style ? `Traveller's style: ${input.style.slice(0, 500)}` : "",
            input.itinerary.length ? `Itinerary:\n${itineraryText(input.itinerary)}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    } as ChatCompletionCreateParamsNonStreaming,
    { signal },
  );
  const raw = res.choices[0]?.message?.content ?? "";
  let rows: unknown[] = [];
  try {
    const obj = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as Record<string, unknown>;
    const list = obj.stays ?? obj.hotels ?? Object.values(obj).find(Array.isArray);
    if (Array.isArray(list)) rows = list;
  } catch {
    throw new Error("The hotel suggestions came back garbled. Please try again.");
  }
  const out = groupStays(rows, (name) => bookingUrl(name, input.destination, start_date, nights, adults, rooms));
  if (!out.length) throw new Error("Couldn't find places to stay. Please try again.");
  return out;
}
