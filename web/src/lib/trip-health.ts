// Pure plan-health scoring. Imported by the client checklist and by unit tests.
import { readiness, type ChecklistFilter, type PlanningReadiness } from "./planning.ts";
import type { ItineraryDay, Neighborhood, Place, TripPlanningState } from "./types";

export type HealthSeverity = "good" | "watch" | "risk";

export interface HealthCheck {
  id: string;
  title: string;
  detail: string;
  severity: Exclude<HealthSeverity, "good">;
  /** Checklist filter that shows the items behind this check. */
  filter?: ChecklistFilter;
  /** Itinerary day this check is about. */
  day?: number;
}

export interface HealthSummary {
  severity: HealthSeverity;
  /** 0–100 */
  score: number;
  /** Active (not dismissed) checks, risks first. */
  checks: HealthCheck[];
  /** Number of checks that fired but were dismissed. */
  hiddenCount: number;
  readiness: PlanningReadiness;
}

export interface HealthInput {
  days: number;
  startDate: string | null;
  itinerary: ItineraryDay[];
  places: Place[];
  restaurants: string[][];
  /** Accepted for future checks; the v2 planner does not produce neighbourhoods yet. */
  neighborhoods?: Neighborhood[];
  planning: TripPlanningState | undefined;
}

const RISK_COST = 28;
const WATCH_COST = 14;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function allHealthChecks(input: HealthInput): HealthCheck[] {
  const checks: HealthCheck[] = [];
  const { itinerary } = input;

  if (!input.startDate) {
    checks.push({
      id: "missing-start-date",
      title: "Add trip dates",
      detail: "Set a start date so each day lines up with the calendar.",
      severity: "watch",
    });
  }

  if (itinerary.length < input.days) {
    checks.push({
      id: "itinerary-days-short",
      title: "Review day coverage",
      detail: `The itinerary covers ${plural(itinerary.length, "day")} of a ${input.days}-day trip.`,
      severity: "risk",
    });
  }

  for (const day of itinerary) {
    if (day.bullets.every((g) => g.items.length === 0)) {
      checks.push({
        id: `empty-day-${day.number}`,
        title: `Day ${day.number} needs detail`,
        detail: "This day has no planned activities yet.",
        severity: "risk",
        day: day.number,
      });
    }
  }

  const r = readiness(itinerary, input.planning);
  if (r.needsBooking > 0) {
    checks.push({
      id: "needs-booking",
      title: "Bookings still open",
      detail: `${plural(r.needsBooking, "item")} marked as needing a booking.`,
      severity: "watch",
      filter: "needs_booking",
    });
  }
  if (r.maybe > 0) {
    checks.push({
      id: "maybe-decisions",
      title: "Decisions still open",
      detail: `${plural(r.maybe, "item")} still marked as maybe.`,
      severity: "watch",
      filter: "maybe",
    });
  }

  if (input.places.length > 0 && !input.places.some((p) => p.lat != null && p.lng != null)) {
    checks.push({
      id: "no-mapped-places",
      title: "Map needs locations",
      detail: "None of the saved places have coordinates yet.",
      severity: "watch",
    });
  }

  if (itinerary.length > 0 && input.restaurants.length === 0) {
    checks.push({
      id: "no-restaurants",
      title: "No places to eat",
      detail: "Ask Atlas for restaurant picks to round out the plan.",
      severity: "watch",
    });
  }

  return checks;
}

export function tripHealth(input: HealthInput): HealthSummary {
  const all = allHealthChecks(input);
  const dismissed = new Set(input.planning?.dismissed_health_checks ?? []);
  const checks = all
    .filter((c) => !dismissed.has(c.id))
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "risk" ? -1 : 1));
  const risks = checks.filter((c) => c.severity === "risk").length;
  const watches = checks.length - risks;
  return {
    severity: risks > 0 ? "risk" : watches > 0 ? "watch" : "good",
    score: Math.max(0, 100 - risks * RISK_COST - watches * WATCH_COST),
    checks,
    hiddenCount: all.length - checks.length,
    readiness: readiness(input.itinerary, input.planning),
  };
}
