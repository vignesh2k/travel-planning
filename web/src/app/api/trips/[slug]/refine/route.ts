import type { NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { refineTrip } from "@/server/refine";
import { getTrip, updateDocument } from "@/server/trips";

export const maxDuration = 120;

export async function POST(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/refine">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { slug } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { instruction?: unknown } | null;
  const instruction = typeof body?.instruction === "string" ? body.instruction.trim() : "";
  if (!instruction) return Response.json({ error: "Say what to change." }, { status: 400 });

  const trip = await getTrip(slug, user.id);
  if (!trip || !trip.is_owner) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const { document, summary } = await refineTrip(trip.document, trip.destination, instruction, req.signal);
    await updateDocument(slug, user.id, document);
    return Response.json({ document, summary });
  } catch (e) {
    console.error("[refine]", e);
    return Response.json({ error: e instanceof Error ? e.message : "Edit failed" }, { status: 502 });
  }
}
