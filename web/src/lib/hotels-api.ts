import type { Neighborhood } from "./types";

/** POST /api/trips/[slug]/hotels — asks the planner for neighbourhoods + hotels and saves them on the trip. */
export async function fetchHotels(slug: string, adults: number, signal?: AbortSignal): Promise<Neighborhood[]> {
  const res = await fetch(`/api/trips/${encodeURIComponent(slug)}/hotels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ adults }),
    signal,
  });
  const data = (await res.json().catch(() => null)) as { neighborhoods?: Neighborhood[]; error?: string } | null;
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data?.neighborhoods ?? [];
}
