import type { NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { saveTrip } from "@/server/trips";

export async function POST(_req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/save">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const ok = await saveTrip((await ctx.params).slug, user.id);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "Not found" }, { status: 404 });
}
