import type { NextRequest } from "next/server";

import { parseDayIn } from "@/lib/budget-math";
import { requireUser } from "@/server/auth";
import { saveBudgetDay } from "@/server/budget";
import { getTrip } from "@/server/trips";

/** Set one day's override and custom items. Owner only. */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/budget/days/[day]">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { slug, day } = await ctx.params;
  const dayNumber = Number(day);
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 60) return Response.json({ error: "Bad day number" }, { status: 400 });

  const parsed = parseDayIn(await req.json().catch(() => null));
  if (typeof parsed === "string") return Response.json({ error: parsed }, { status: 400 });

  const trip = await getTrip(slug, user.id);
  if (!trip || !trip.is_owner) return Response.json({ error: "Not found" }, { status: 404 });
  const saved = await saveBudgetDay(trip.id, dayNumber, parsed);
  return saved ? Response.json(saved) : Response.json({ error: "No budget for that day" }, { status: 404 });
}
