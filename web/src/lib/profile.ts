import type { BudgetTier, Pace, UserProfileIn } from "./types";

export interface CleanProfile {
  diet: string | null;
  budget: BudgetTier | null;
  pace: Pace | null;
  interests: string[];
  notes: string | null;
}

const BUDGETS: BudgetTier[] = ["cheap", "mid", "premium"];
const PACES: Pace[] = ["relaxed", "balanced", "packed"];

const text = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t || null;
};

/** Validate untrusted profile input into the stored shape. */
export function cleanProfile(raw: unknown): CleanProfile {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const interests = Array.isArray(o.interests)
    ? [...new Set(o.interests.map((i) => text(i, 40)).filter((i): i is string => !!i))].slice(0, 12)
    : [];
  return {
    diet: text(o.diet, 80),
    budget: BUDGETS.includes(o.budget as BudgetTier) ? (o.budget as BudgetTier) : null,
    pace: PACES.includes(o.pace as Pace) ? (o.pace as Pace) : null,
    interests,
    notes: text(o.notes, 500),
  };
}

/** One line the planner can read, e.g. "vegetarian. mid budget. relaxed pace. Interests: food, art". */
export function profileSummary(p: UserProfileIn | null | undefined): string {
  if (!p) return "";
  return [p.diet, p.budget && `${p.budget} budget`, p.pace && `${p.pace} pace`, p.interests?.length ? `Interests: ${p.interests.join(", ")}` : "", p.notes]
    .filter(Boolean)
    .join(". ");
}
