import type { NextRequest } from "next/server";

import { parsePlanning } from "@/lib/planning";
import { requireUser } from "@/server/auth";
import { getTrip, updateDocument } from "@/server/trips";

/** Replace the trip's planning state (statuses, notes, dismissed checks). Owner only. */
export async function PUT(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { slug } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { planning?: unknown } | null;
  const parsed = parsePlanning(body?.planning);
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const trip = await getTrip(slug, user.id);
  if (!trip || !trip.is_owner) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const ok = await updateDocument(slug, user.id, { ...trip.document, planning: parsed.planning });
    if (!ok) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json({ planning: parsed.planning });
  } catch (e) {
    console.error("[planning]", e);
    return Response.json({ error: "Couldn't save the checklist" }, { status: 500 });
  }
}
