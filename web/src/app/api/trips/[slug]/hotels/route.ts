import type { NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { suggestHotels } from "@/server/hotels";
import { getTrip, updateDocument } from "@/server/trips";

export const maxDuration = 120;

export async function POST(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/hotels">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const { slug } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { adults?: unknown } | null;
  const rawAdults = body?.adults ?? 2;
  if (typeof rawAdults !== "number" || !Number.isInteger(rawAdults) || rawAdults < 1 || rawAdults > 10) {
    return Response.json({ error: "Adults must be a whole number from 1 to 10." }, { status: 400 });
  }

  const trip = await getTrip(slug, user.id);
  if (!trip || !trip.is_owner) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const neighborhoods = await suggestHotels(
      {
        destination: trip.destination,
        days: trip.days,
        startDate: trip.start_date,
        adults: rawAdults,
        itinerary: trip.document.itinerary,
        style: trip.travel_style ?? "",
      },
      req.signal,
    );
    // Re-read so a refine/swap that landed while the model was thinking isn't clobbered.
    const latest = (await getTrip(slug, user.id)) ?? trip;
    await updateDocument(slug, user.id, { ...latest.document, neighborhoods });
    return Response.json({ neighborhoods });
  } catch (e) {
    console.error("[hotels]", e);
    return Response.json({ error: e instanceof Error ? e.message : "Couldn't find hotels" }, { status: 502 });
  }
}
