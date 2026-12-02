import type { BudgetView } from "./budget-math";
import type { BudgetDay, BudgetDayIn } from "./types";

async function fail(res: Response): Promise<never> {
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new Error(data?.error ?? `Request failed (${res.status})`);
}

/** The trip's budget, or null when none has been estimated yet. */
export async function getBudget(slug: string, signal?: AbortSignal): Promise<BudgetView | null> {
  const res = await fetch(`/api/trips/${slug}/budget`, { signal, cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) await fail(res);
  return res.json();
}

/** Estimate or re-estimate (owner only). Slow: one LLM call. */
export async function generateBudget(slug: string, signal?: AbortSignal): Promise<BudgetView> {
  const res = await fetch(`/api/trips/${slug}/budget`, { method: "POST", signal });
  if (!res.ok) await fail(res);
  return res.json();
}

export async function saveBudgetDay(slug: string, day: number, body: BudgetDayIn, signal?: AbortSignal): Promise<BudgetDay> {
  const res = await fetch(`/api/trips/${slug}/budget/days/${day}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) await fail(res);
  return res.json();
}
