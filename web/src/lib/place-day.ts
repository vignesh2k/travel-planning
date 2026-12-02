import type { ItineraryDay, Place } from "./types";

/** Which itinerary day a place belongs to: explicit `day`, else first day whose text mentions it. */
export function placeDay(place: Place, itinerary: ItineraryDay[]): number | null {
  if (place.day) return place.day;
  const needle = place.name.split(",")[0].trim().toLowerCase();
  if (needle.length < 3) return null;
  for (const d of itinerary) {
    const text = [d.title, ...d.bullets.flatMap((b) => b.items)].join(" ").toLowerCase();
    if (text.includes(needle)) return d.number;
  }
  return null;
}
