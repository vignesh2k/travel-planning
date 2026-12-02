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
