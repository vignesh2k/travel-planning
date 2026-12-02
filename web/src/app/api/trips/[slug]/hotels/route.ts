import type { NextRequest } from "next/server";

import { parseStayPreferences, stayNights } from "@/lib/stay";
import type { StaySearch } from "@/lib/types";
import { requireUser } from "@/server/auth";
import { suggestHotels } from "@/server/hotels";
import { getTrip, updateDocument } from "@/server/trips";

export const maxDuration = 120;

export async function POST(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/hotels">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { slug } = await ctx.params;
  const parsed = parseStayPreferences(await req.json().catch(() => null));
  if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });

  const trip = await getTrip(slug, user.id);
  if (!trip || !trip.is_owner) return Response.json({ error: "Not found" }, { status: 404 });
  const stay: StaySearch = { ...parsed.preferences, start_date: trip.start_date, nights: stayNights(trip.days) };
  try {
    const neighborhoods = await suggestHotels(
      {
        destination: trip.destination,
        stay,
        itinerary: trip.document.itinerary,
        style: trip.travel_style ?? "",
      },
      req.signal,
    );
    // Re-read so a refine/swap that landed while the model was thinking isn't clobbered.
    const latest = await getTrip(slug, user.id);
    if (!latest || !latest.is_owner) return Response.json({ error: "Not found" }, { status: 404 });
    const results = { neighborhoods, stay_search: stay };
    const saved = await updateDocument(slug, user.id, { ...latest.document, ...results });
    if (!saved) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json(results);
  } catch (e) {
    console.error("[hotels]", e);
    return Response.json({ error: e instanceof Error ? e.message : "Couldn't find hotels" }, { status: 502 });
  }
}
