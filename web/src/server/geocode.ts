import "server-only";

import { type Coords, googleBackoffMs, parseGoogle, parsePhoton } from "./geocode-parse";

// Hits and confirmed misses are cached for the life of the server instance.
// Transient failures (timeouts, 5xx) are not cached.
const cache = new Map<string, Coords | null>();
const MAX = 2000;
// Google is skipped until this time after it refuses us (billing off, bad key, quota).
let googlePausedUntil = 0;

async function viaGoogle(name: string, key: string): Promise<Coords | null | "unavailable"> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", name);
  url.searchParams.set("key", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) return "unavailable"; // transient: fall back for this call only
  const data = await res.json();
  const pause = googleBackoffMs(data);
  if (pause) googlePausedUntil = Date.now() + pause;
  return parseGoogle(data);
}

async function viaPhoton(name: string): Promise<Coords | null> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", name);
  url.searchParams.set("limit", "1");
  const res = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { "User-Agent": "Atlas trip planner" } });
  if (!res.ok) throw new Error(`photon ${res.status}`);
  return parsePhoton(await res.json());
}

/** Google Geocoding when it works, Photon (OpenStreetMap) otherwise. Never throws. */
export async function geocode(name: string): Promise<Coords | null> {
  const key = name.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key) ?? null;
  try {
    let result: Coords | null | "unavailable" = "unavailable";
    const googleKey = process.env.GOOGLE_MAPS_API_KEY;
    if (googleKey && Date.now() >= googlePausedUntil) {
      result = await viaGoogle(name, googleKey).catch(() => "unavailable" as const);
    }
    if (result === "unavailable") result = await viaPhoton(name);
    if (cache.size >= MAX) cache.delete(cache.keys().next().value!);
    cache.set(key, result);
    return result;
  } catch {
    return null;
  }
}
