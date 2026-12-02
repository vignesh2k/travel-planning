import type { NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { deleteTrip, getTrip } from "@/server/trips";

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
