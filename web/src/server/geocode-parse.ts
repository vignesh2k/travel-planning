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
