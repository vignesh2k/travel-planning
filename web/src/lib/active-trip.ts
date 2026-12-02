import type { TripSummary } from "./types";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function daysBetween(startIso: string, today: Date): number {
  const start = new Date(`${startIso}T00:00:00`);
  const t = new Date(`${ymd(today)}T00:00:00`);
  return Math.round((t.getTime() - start.getTime()) / MS_PER_DAY);
}

export interface ActiveTrip {
  trip: TripSummary;
  dayNumber: number; // 1-indexed
  totalDays: number;
}

/** The trip happening today (start_date ≤ today < start_date + days); newest wins on overlap. */
export function findActiveTrip(trips: TripSummary[], today: Date = new Date()): ActiveTrip | null {
  const hits: ActiveTrip[] = [];
  for (const trip of trips) {
    if (!trip.start_date) continue;
    const offset = daysBetween(trip.start_date, today);
    if (offset >= 0 && offset < trip.days) hits.push({ trip, dayNumber: offset + 1, totalDays: trip.days });
  }
  hits.sort((a, b) => new Date(b.trip.created_at).getTime() - new Date(a.trip.created_at).getTime());
  return hits[0] ?? null;
}

/** The soonest dated trip that hasn't started yet. */
export function nextTrip(trips: TripSummary[], today: Date = new Date()): { trip: TripSummary; daysUntil: number } | null {
  let best: { trip: TripSummary; daysUntil: number } | null = null;
  for (const trip of trips) {
    if (!trip.start_date) continue;
    const until = -daysBetween(trip.start_date, today);
    if (until > 0 && (!best || until < best.daysUntil)) best = { trip, daysUntil: until };
  }
  return best;
}
