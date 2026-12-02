export function makeSlug(destination: string, days: number): string {
  const base = destination
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join("");
  return `${base || "trip"}-${days}d-${rand}`;
}

export function centroid(points: { lat: number | null; lng: number | null }[]): { lat: number | null; lng: number | null } {
  const valid = points.filter((p): p is { lat: number; lng: number } => p.lat != null && p.lng != null);
  if (!valid.length) return { lat: null, lng: null };
  return {
    lat: valid.reduce((s, p) => s + p.lat, 0) / valid.length,
    lng: valid.reduce((s, p) => s + p.lng, 0) / valid.length,
  };
}

/** Generation can run up to 5 min; only sweep drafts older than that (+1 min slack). */
export function draftSweepCutoff(now: Date = new Date()): string {
  return new Date(now.getTime() - 6 * 60_000).toISOString();
}

/** Replace restaurant `from` with `to` (stored as name/area/must-try), removing any other copy of `to`. */
export function swapRestaurant(rows: string[][], from: string, to: string[]): string[][] | null {
  const key = (s: string) => s.trim().toLowerCase();
  const idx = rows.findIndex((r) => key(r[0] ?? "") === key(from));
  if (idx === -1) return null;
  const next = to.slice(0, 3);
  return rows.flatMap((r, i) => (i === idx ? [next] : key(r[0] ?? "") === key(next[0]) ? [] : [r]));
}

/** A valid calendar date "YYYY-MM-DD", null to clear, or undefined when invalid. */
export function parseStartDate(v: unknown): string | null | undefined {
  if (v === null) return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : undefined;
}

/** Run fn; on failure wait `delayMs` and try exactly once more. */
export async function retryOnce<T>(fn: () => Promise<T>, delayMs = 600): Promise<T> {
  try {
    return await fn();
  } catch {
    await new Promise((r) => setTimeout(r, delayMs));
    return fn();
  }
}

/** Strip owner-only fields (the share token) before sending a trip to a non-owner. */
export function forViewer<T extends { share_token: string | null; is_owner: boolean }>(trip: T): T {
  return trip.is_owner ? trip : { ...trip, share_token: null };
}
