import type { NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { swapRestaurant } from "@/server/trip-helpers";
import { getTrip, updateDocument } from "@/server/trips";

/** Swap one restaurant for another: { from: string, to: [name, area, mustTry] }. Owner only. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/restaurants">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { slug } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { from?: unknown; to?: unknown } | null;
  const from = typeof body?.from === "string" ? body.from : "";
  const to = Array.isArray(body?.to) ? body.to.slice(0, 3).map((v) => (typeof v === "string" ? v.slice(0, 200) : "")) : [];
  if (!from || !to[0]) return Response.json({ error: "Bad swap" }, { status: 400 });

  const trip = await getTrip(slug, user.id);
  if (!trip || !trip.is_owner) return Response.json({ error: "Not found" }, { status: 404 });
  const rows = swapRestaurant(trip.document.restaurants, from, to);
  if (!rows) return Response.json({ error: "That restaurant isn't in the plan any more" }, { status: 409 });
  await updateDocument(slug, user.id, { ...trip.document, restaurants: rows });
  return Response.json({ restaurants: rows });
}
