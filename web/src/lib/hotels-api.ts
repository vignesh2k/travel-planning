import type { StayPreferences, TripDocument } from "./types";

export type StayResults = Pick<TripDocument, "neighborhoods" | "stay_search">;

/** POST /api/trips/[slug]/hotels — asks the planner for neighbourhoods + hotels and saves them on the trip. */
export async function fetchHotels(slug: string, preferences: StayPreferences, signal?: AbortSignal): Promise<StayResults> {
  const res = await fetch(`/api/trips/${encodeURIComponent(slug)}/hotels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(preferences),
    signal,
  });
  const data = (await res.json().catch(() => null)) as (Partial<StayResults> & { error?: string }) | null;
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  if (!data?.neighborhoods?.length || !data.stay_search) throw new Error("Couldn't find hotels. Please try again.");
  return { neighborhoods: data.neighborhoods, stay_search: data.stay_search };
}
