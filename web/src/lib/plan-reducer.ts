import type { ItineraryDay, Place, PlanEvent } from "./types";

export interface LiveTrip {
  slug: string | null;
  destination: string;
  days: number;
  startDate: string | null;
  status: string;
  itinerary: ItineraryDay[];
  places: Place[];
  restaurants: string[][];
  phase: "idle" | "streaming" | "done" | "error";
  error?: string;
  warning?: string;
}

export function emptyLiveTrip(): LiveTrip {
  return { slug: null, destination: "", days: 0, startDate: null, status: "", itinerary: [], places: [], restaurants: [], phase: "idle" };
}

export function reducePlan(s: LiveTrip, ev: PlanEvent): LiveTrip {
  switch (ev.type) {
    case "trip":
      return { ...s, slug: ev.slug, destination: ev.destination, days: ev.days, startDate: ev.start_date, phase: "streaming" };
    case "status":
      return { ...s, status: ev.message };
    case "day":
      return {
        ...s,
        itinerary: [...s.itinerary.filter((d) => d.number !== ev.day.number), ev.day].sort((a, b) => a.number - b.number),
      };
    case "place": {
      const key = ev.place.name.toLowerCase();
      return { ...s, places: [...s.places.filter((p) => p.name.toLowerCase() !== key), ev.place] };
    }
    case "restaurants":
      return { ...s, restaurants: ev.rows };
    case "warning":
      return { ...s, warning: ev.message };
    case "done":
      return { ...s, phase: "done", status: "" };
    case "error":
      return { ...s, phase: "error", error: ev.message };
  }
}
