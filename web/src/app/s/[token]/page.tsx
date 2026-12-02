import type { Metadata } from "next";
import { cache } from "react";

import { NotFound } from "@/components/NotFound";
import { TripWorkspace } from "@/components/TripWorkspace";
import { initialDesktop } from "@/lib/server-device";
import { getPublicTrip } from "@/server/trips";

// generateMetadata and the page share one lookup per request.
const loadShared = cache((token: string) => getPublicTrip(token));

export async function generateMetadata({ params }: PageProps<"/s/[token]">): Promise<Metadata> {
  const trip = await loadShared((await params).token);
  return trip ? { title: `${trip.destination} · ${trip.days} days — Atlas` } : { title: "Atlas" };
}

export default async function SharedTripPage({ params }: PageProps<"/s/[token]">) {
  const trip = await loadShared((await params).token);
  if (!trip) return <NotFound title="Plan not found" body="This shared link may have been turned off." />;
  return (
    <TripWorkspace
      initialDesktop={await initialDesktop()}
      readOnly
      trip={{
        slug: trip.slug,
        destination: trip.destination,
        days: trip.days,
        startDate: trip.start_date,
        itinerary: trip.document.itinerary,
        places: trip.document.places,
        restaurants: trip.document.restaurants,
        isOwner: false,
        isSaved: true,
        shareToken: null,
        neighborhoods: trip.document.neighborhoods,
        staySearch: trip.document.stay_search,
        planning: trip.document.planning,
      }}
    />
  );
}
