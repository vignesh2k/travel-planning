// Pure planning-status helpers (no React, no server imports) so `node --test` can load them.
import type { ItineraryBulletGroup, ItineraryDay, PlanningStatusValue, TripPlanningState } from "./types.ts";

export const PLANNING_STATUSES: PlanningStatusValue[] = ["idea", "maybe", "needs_booking", "booked", "paid", "skip"];

export const STATUS_LABEL: Record<PlanningStatusValue, string> = {
  idea: "Idea",
  maybe: "Maybe",
  needs_booking: "Needs booking",
  booked: "Booked",
  paid: "Paid",
  skip: "Skip",
};

export const NOTE_MAX = 500;
export const PLANNING_VERSION = 2;

export type ChecklistFilter = "all" | "open" | "needs_booking" | "maybe" | "booked" | "skip";

export const CHECKLIST_FILTERS: { value: ChecklistFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "needs_booking", label: "To book" },
  { value: "maybe", label: "Maybe" },
  { value: "booked", label: "Booked" },
  { value: "skip", label: "Skipped" },
];

export interface PlanningActivity {
  id: string;
  day: number;
  time: ItineraryBulletGroup["time"];
  index: number;
  text: string;
  status: PlanningStatusValue;
  note?: string;
}

export interface PlanningReadiness {
  total: number;
  /** booked + paid */
  confirmed: number;
  booked: number;
  paid: number;
  needsBooking: number;
  maybe: number;
  ideas: number;
  skipped: number;
  /** needs_booking + maybe */
  open: number;
}

export function defaultPlanning(): TripPlanningState {
  return { statuses: {}, notes: {}, dismissed_health_checks: [], last_editor_version: PLANNING_VERSION };
}

/** Fill in missing fields of a possibly partial / absent stored state. */
export function ensurePlanning(p: Partial<TripPlanningState> | null | undefined): TripPlanningState {
  return {
    statuses: p?.statuses ?? {},
    notes: p?.notes ?? {},
    dismissed_health_checks: p?.dismissed_health_checks ?? [],
    last_editor_version: p?.last_editor_version ?? PLANNING_VERSION,
  };
}

/** Stable key for one itinerary item. Same format as v1 so stored statuses keep working. */
export function activityId(day: number, time: string, index: number): string {
  return `day-${day}-${time.toLowerCase()}-${index}`;
}

/** Status of one item; unset items are ideas. */
export function activityStatus(
  planning: TripPlanningState | undefined,
  day: number,
  time: string,
  index: number,
): PlanningStatusValue {
  return planning?.statuses[activityId(day, time, index)] ?? "idea";
}

export function listActivities(itinerary: ItineraryDay[], planning: TripPlanningState | undefined): PlanningActivity[] {
  const out: PlanningActivity[] = [];
  for (const day of itinerary) {
    for (const group of day.bullets) {
      group.items.forEach((text, index) => {
        const id = activityId(day.number, group.time, index);
        const note = planning?.notes[id];
        out.push({ id, day: day.number, time: group.time, index, text, status: planning?.statuses[id] ?? "idea", ...(note ? { note } : {}) });
      });
    }
  }
  return out;
}

export function readiness(itinerary: ItineraryDay[], planning: TripPlanningState | undefined): PlanningReadiness {
  const r: PlanningReadiness = { total: 0, confirmed: 0, booked: 0, paid: 0, needsBooking: 0, maybe: 0, ideas: 0, skipped: 0, open: 0 };
  for (const a of listActivities(itinerary, planning)) {
    r.total += 1;
    if (a.status === "booked") r.booked += 1;
    else if (a.status === "paid") r.paid += 1;
    else if (a.status === "needs_booking") r.needsBooking += 1;
    else if (a.status === "maybe") r.maybe += 1;
    else if (a.status === "skip") r.skipped += 1;
    else r.ideas += 1;
  }
  r.confirmed = r.booked + r.paid;
  r.open = r.needsBooking + r.maybe;
  return r;
}

export function matchesFilter(status: PlanningStatusValue, filter: ChecklistFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "open":
      return status === "needs_booking" || status === "maybe";
    case "booked":
      return status === "booked" || status === "paid";
    default:
      return status === filter;
  }
}

export function filterCounts(activities: PlanningActivity[]): Record<ChecklistFilter, number> {
  const counts = { all: 0, open: 0, needs_booking: 0, maybe: 0, booked: 0, skip: 0 } as Record<ChecklistFilter, number>;
  for (const a of activities) for (const f of CHECKLIST_FILTERS) if (matchesFilter(a.status, f.value)) counts[f.value] += 1;
  return counts;
}

/** "idea" is the default, so it is stored as the absence of a key. */
export function setStatus(planning: TripPlanningState | undefined, id: string, status: PlanningStatusValue): TripPlanningState {
  const p = ensurePlanning(planning);
  const statuses = { ...p.statuses };
  if (status === "idea") delete statuses[id];
  else statuses[id] = status;
  return { ...p, statuses, last_editor_version: PLANNING_VERSION };
}

/** Blank notes are removed; long notes are truncated to NOTE_MAX. */
export function setNote(planning: TripPlanningState | undefined, id: string, note: string): TripPlanningState {
  const p = ensurePlanning(planning);
  const notes = { ...p.notes };
  if (note.trim()) notes[id] = note.slice(0, NOTE_MAX);
  else delete notes[id];
  return { ...p, notes, last_editor_version: PLANNING_VERSION };
}

export function dismissCheck(planning: TripPlanningState | undefined, checkId: string): TripPlanningState {
  const p = ensurePlanning(planning);
  if (p.dismissed_health_checks.includes(checkId)) return p;
  return { ...p, dismissed_health_checks: [...p.dismissed_health_checks, checkId], last_editor_version: PLANNING_VERSION };
}

export function restoreChecks(planning: TripPlanningState | undefined): TripPlanningState {
  return { ...ensurePlanning(planning), dismissed_health_checks: [], last_editor_version: PLANNING_VERSION };
}

const MAX_KEYS = 2000;
const MAX_KEY_LEN = 120;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Validate an untrusted planning payload (API input). */
export function parsePlanning(raw: unknown): { ok: true; planning: TripPlanningState } | { ok: false; error: string } {
  if (!isObj(raw)) return { ok: false, error: "planning must be an object" };
  const statusesIn = raw.statuses ?? {};
  const notesIn = raw.notes ?? {};
  const dismissedIn = raw.dismissed_health_checks ?? [];
  if (!isObj(statusesIn)) return { ok: false, error: "statuses must be an object" };
  if (!isObj(notesIn)) return { ok: false, error: "notes must be an object" };
  if (!Array.isArray(dismissedIn)) return { ok: false, error: "dismissed_health_checks must be an array" };
  if (Object.keys(statusesIn).length > MAX_KEYS || Object.keys(notesIn).length > MAX_KEYS || dismissedIn.length > MAX_KEYS) {
    return { ok: false, error: "Too many entries" };
  }

  const statuses: Record<string, PlanningStatusValue> = {};
  for (const [k, v] of Object.entries(statusesIn)) {
    if (k.length > MAX_KEY_LEN) return { ok: false, error: "Key too long" };
    if (typeof v !== "string" || !PLANNING_STATUSES.includes(v as PlanningStatusValue)) {
      return { ok: false, error: `Unknown status for ${k}` };
    }
    if (v !== "idea") statuses[k] = v as PlanningStatusValue;
  }
  const notes: Record<string, string> = {};
  for (const [k, v] of Object.entries(notesIn)) {
    if (k.length > MAX_KEY_LEN) return { ok: false, error: "Key too long" };
    if (typeof v !== "string") return { ok: false, error: `Note for ${k} must be a string` };
    if (v.length > NOTE_MAX) return { ok: false, error: `Notes are limited to ${NOTE_MAX} characters` };
    if (v.trim()) notes[k] = v;
  }
  if (!dismissedIn.every((d) => typeof d === "string" && d.length <= MAX_KEY_LEN)) {
    return { ok: false, error: "dismissed_health_checks must be strings" };
  }
  const version = raw.last_editor_version;
  return {
    ok: true,
    planning: {
      statuses,
      notes,
      dismissed_health_checks: [...new Set(dismissedIn as string[])],
      last_editor_version: typeof version === "number" && Number.isFinite(version) ? version : PLANNING_VERSION,
    },
  };
}
