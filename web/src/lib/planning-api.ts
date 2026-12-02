import type { TripPlanningState } from "./types";

/** PUT the full planning state; resolves with what the server stored. */
export async function savePlanning(
  slug: string,
  planning: TripPlanningState,
  opts: { signal?: AbortSignal; keepalive?: boolean } = {},
): Promise<TripPlanningState> {
  const res = await fetch(`/api/trips/${encodeURIComponent(slug)}/planning`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planning }),
    signal: opts.signal,
    keepalive: opts.keepalive,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? `Couldn't save (${res.status})`);
  }
  return ((await res.json()) as { planning: TripPlanningState }).planning;
}
