export type Coords = { lat: number; lng: number };

/** Coords, null for a confirmed miss, or "unavailable" when Google refused (billing, quota, key). */
export function parseGoogle(data: unknown): Coords | null | "unavailable" {
  const d = data as { status?: string; results?: { geometry: { location: Coords } }[] };
  if (d?.status === "OK" && d.results?.length) {
    const { lat, lng } = d.results[0].geometry.location;
    return { lat, lng };
  }
  if (d?.status === "ZERO_RESULTS") return null;
  return "unavailable";
}

export function parsePhoton(data: unknown): Coords | null {
  const f = (data as { features?: { geometry?: { coordinates?: number[] } }[] })?.features?.[0];
  const c = f?.geometry?.coordinates;
  if (!c || c.length < 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) return null;
  return { lat: c[1], lng: c[0] };
}

/** How long to stop asking Google after this response: hours for refusals (billing/key), a minute for rate limits, 0 otherwise. */
export function googleBackoffMs(data: unknown): number {
  const status = (data as { status?: string } | null)?.status;
  if (status === "REQUEST_DENIED" || status === "OVER_DAILY_LIMIT") return 6 * 60 * 60 * 1000;
  if (status === "OVER_QUERY_LIMIT") return 60 * 1000;
  return 0;
}
