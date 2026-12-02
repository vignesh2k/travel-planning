import type { NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { generateBudget, loadBudget } from "@/server/budget";
import { getTrip, profileAddendum } from "@/server/trips";

export const maxDuration = 120;

/** The trip's budget, or 404 when none has been estimated yet. Anyone who can view the trip can read it. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/budget">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const trip = await getTrip((await ctx.params).slug, user.id);
  if (!trip) return Response.json({ error: "Not found" }, { status: 404 });
  const budget = await loadBudget(trip.id, trip.is_owner);
  return budget ? Response.json(budget) : Response.json({ error: "No budget yet" }, { status: 404 });
}

/** Estimate (or re-estimate) the budget. Owner only; keeps overrides and custom items. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/budget">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const trip = await getTrip((await ctx.params).slug, user.id);
  if (!trip || !trip.is_owner) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const profile = await profileAddendum(user.id).catch(() => "");
    const budget = await generateBudget(
      { id: trip.id, destination: trip.destination, days: trip.days, travel_style: trip.travel_style, itinerary: trip.document.itinerary },
      profile,
      req.signal,
    );
    return Response.json(budget);
  } catch (e) {
    console.error("[budget]", e);
    return Response.json({ error: e instanceof Error ? e.message : "Estimate failed" }, { status: 502 });
  }
}
