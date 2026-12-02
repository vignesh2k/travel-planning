import type { NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { parseStartDate } from "@/server/trip-helpers";
import { deleteTrip, getTrip, setStartDate } from "@/server/trips";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/trips/[slug]">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const trip = await getTrip((await ctx.params).slug, user.id);
  return trip ? Response.json(trip) : Response.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/trips/[slug]">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const ok = await deleteTrip((await ctx.params).slug, user.id);
  return ok ? new Response(null, { status: 204 }) : Response.json({ error: "Not found" }, { status: 404 });
}

/** PATCH { start_date: "YYYY-MM-DD" | null } — owner only. */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const body = (await req.json().catch(() => null)) as { start_date?: unknown } | null;
  const startDate = parseStartDate(body?.start_date);
  if (startDate === undefined) return Response.json({ error: "Use a real date (YYYY-MM-DD) or null" }, { status: 400 });
  const ok = await setStartDate((await ctx.params).slug, user.id, startDate);
  return ok ? Response.json({ start_date: startDate }) : Response.json({ error: "Not found" }, { status: 404 });
}
