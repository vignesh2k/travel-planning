import "server-only";

import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";

import { type BudgetView, type Estimate, mergeEstimate, parseEstimate } from "@/lib/budget-math";
import type { Budget, BudgetDay, BudgetDayIn, ItineraryDay } from "@/lib/types";

import { gbpRate } from "./fx";
import { MODELS } from "./models";
import { openrouter } from "./openrouter";
import { supabaseAdmin } from "./supabase-admin";

const BUDGET_SYSTEM = `You estimate per-person daily travel spending with a category breakdown.

Return ONLY one JSON object, no prose, no markdown. Keep it flat — exactly this shape:
{"currency":"JPY","lines":[{"day":1,"label":"Food","amount":6000},{"day":1,"label":"Activities","amount":3000}]}

Rules:
- "currency" is the ISO 4217 code used at the destination (JPY for Kyoto, EUR for Lisbon, USD for New York).
- Amounts are whole numbers in that currency, PER PERSON, PER DAY, EXCLUDING flights and lodging.
- Give 3 to 5 lines per day, one line per category. Every day in the trip must appear.
- Good labels: Food, Activities, Local transport, Misc, Coffee & snacks, Tickets & entries, Tips & extras.
  Tailor them to what the day actually involves — a beach day shouldn't list "Tickets & entries".
- Use realistic current local prices. Round to natural increments (¥500, €5, $5).
- Match the travel style: shoestring is cheap, comfortable is mid, splurge is premium. Default to comfortable.
- Vary days by intensity: a packed sightseeing day costs more than a slow day or a travel day.`;

export interface EstimateInput {
  destination: string;
  style: string;
  profile?: string;
  itinerary: ItineraryDay[];
  /** Used when the itinerary is empty. */
  dayCount: number;
}

function dayLines(itinerary: ItineraryDay[]): string {
  return itinerary
    .map((d) => {
      const acts = d.bullets.flatMap((b) => b.items).join("; ").slice(0, 300);
      return `Day ${d.number}: ${d.title}${acts ? ` — ${acts}` : ""}`;
    })
    .join("\n");
}

/** One Muse Ember call → per-day breakdown in local currency. Pure (no DB). */
export async function estimateBudget(input: EstimateInput, signal?: AbortSignal): Promise<Estimate> {
  const dayCount = input.itinerary.length || input.dayCount;
  if (dayCount < 1) throw new Error("This trip has no days to budget.");
  const res = await openrouter().chat.completions.create(
    {
      model: MODELS.fast,
      max_tokens: 8000,
      temperature: 0.2,
      response_format: { type: "json_object" },
      reasoning: { effort: "low", exclude: true },
      messages: [
        { role: "system", content: BUDGET_SYSTEM },
        {
          role: "user",
          content: [
            `Destination: ${input.destination}`,
            `Days: ${dayCount}`,
            input.style ? `Travel style: ${input.style.slice(0, 400)}` : "",
            input.profile ? `Traveller: ${input.profile.slice(0, 400)}` : "",
            input.itinerary.length ? `Itinerary:\n${dayLines(input.itinerary)}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    } as ChatCompletionCreateParamsNonStreaming,
    { signal },
  );
  return parseEstimate(res.choices[0]?.message?.content ?? "", dayCount);
}

const table = () => supabaseAdmin().from("trip_budgets");

interface BudgetRow extends Budget {
  created_at?: string;
}

function toView(row: BudgetRow): BudgetView {
  const rate = Number(row.gbp_rate);
  return {
    trip_id: row.trip_id,
    currency: row.currency,
    gbp_rate: rate,
    gbp_rate_date: row.gbp_rate_date,
    days: row.days ?? [],
    updated_at: row.updated_at,
    // Rate 1 for a non-GBP currency means the FX lookup failed when the budget was made.
    fx_ok: row.currency === "GBP" || rate !== 1,
  };
}

/**
 * The stored budget for a trip, or null. Callers MUST have checked access via getTrip first —
 * this uses the service-role client. If the FX rate was unavailable at generation time, retries
 * it (and persists the fix when `canWrite`).
 */
export async function loadBudget(tripId: string, canWrite: boolean): Promise<BudgetView | null> {
  const { data, error } = await table().select("*").eq("trip_id", tripId).maybeSingle();
  if (error) throw new Error(`loadBudget: ${error.message}`);
  if (!data) return null;
  const view = toView(data as BudgetRow);
  if (!view.fx_ok) {
    const fx = await gbpRate(view.currency);
    if (fx.ok) {
      view.gbp_rate = fx.rate;
      view.gbp_rate_date = fx.date;
      view.fx_ok = true;
      if (canWrite) await table().update({ gbp_rate: fx.rate, gbp_rate_date: fx.date }).eq("trip_id", tripId);
    }
  }
  return view;
}

/** Estimate (or re-estimate) and upsert, keeping the owner's overrides and custom items. Owner-only: check first. */
export async function generateBudget(
  trip: { id: string; destination: string; days: number; travel_style: string; itinerary: ItineraryDay[] },
  profile: string,
  signal?: AbortSignal,
): Promise<BudgetView> {
  const [estimate, prior] = await Promise.all([
    estimateBudget({ destination: trip.destination, style: trip.travel_style, profile, itinerary: trip.itinerary, dayCount: trip.days }, signal),
    table().select("days").eq("trip_id", trip.id).maybeSingle(),
  ]);
  const fx = await gbpRate(estimate.currency);
  const days = mergeEstimate(estimate, ((prior.data as { days?: BudgetDay[] } | null)?.days) ?? [], trip.itinerary.map((d) => d.title));
  const { data, error } = await table()
    .upsert(
      { trip_id: trip.id, currency: estimate.currency, gbp_rate: fx.rate, gbp_rate_date: fx.date, days, updated_at: new Date().toISOString() },
      { onConflict: "trip_id" },
    )
    .select("*")
    .single();
  if (error) throw new Error(`generateBudget: ${error.message}`);
  return toView(data as BudgetRow);
}

/** Update one day's override + custom items. Returns the saved day, or null when there's no budget/day. Owner-only: check first. */
export async function saveBudgetDay(tripId: string, dayNumber: number, input: BudgetDayIn): Promise<BudgetDay | null> {
  const { data, error } = await table().select("days").eq("trip_id", tripId).maybeSingle();
  if (error) throw new Error(`saveBudgetDay: ${error.message}`);
  const days = (data as { days?: BudgetDay[] } | null)?.days;
  if (!days) return null;
  const idx = days.findIndex((d) => d.number === dayNumber);
  if (idx < 0) return null;
  days[idx] = { ...days[idx], override: input.override, items: input.items };
  const { error: upErr } = await table().update({ days, updated_at: new Date().toISOString() }).eq("trip_id", tripId);
  if (upErr) throw new Error(`saveBudgetDay: ${upErr.message}`);
  return days[idx];
}
