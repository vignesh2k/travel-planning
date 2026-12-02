import "server-only";

import { serverEnv } from "./env";

type Coords = { lat: number; lng: number };

// Hits and confirmed misses are cached for the life of the server instance.
// Transient failures (timeouts, 5xx) are not cached.
const cache = new Map<string, Coords | null>();
const MAX = 2000;

export async function geocode(name: string): Promise<Coords | null> {
  const key = name.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key) ?? null;
  try {
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    url.searchParams.set("address", name);
    url.searchParams.set("key", serverEnv().googleMapsKey);
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      status: string;
      results?: { geometry: { location: Coords } }[];
    };
    let result: Coords | null = null;
    if (data.status === "OK" && data.results?.length) {
      const { lat, lng } = data.results[0].geometry.location;
      result = { lat, lng };
    } else if (data.status !== "ZERO_RESULTS") {
      return null; // quota / denied / unknown — don't cache
    }
    if (cache.size >= MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, result);
    return result;
  } catch {
    return null;
  }
}
