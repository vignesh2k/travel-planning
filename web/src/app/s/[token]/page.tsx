import type { Metadata } from "next";

import { NotFound } from "@/components/NotFound";
import { TripWorkspace } from "@/components/TripWorkspace";
import { getPublicTrip } from "@/server/trips";

export async function generateMetadata({ params }: PageProps<"/s/[token]">): Promise<Metadata> {
  const trip = await getPublicTrip((await params).token);
  return trip ? { title: `${trip.destination} · ${trip.days} days — Atlas` } : { title: "Atlas" };
}

export default async function SharedTripPage({ params }: PageProps<"/s/[token]">) {
  const trip = await getPublicTrip((await params).token);
  if (!trip) return <NotFound title="Plan not found" body="This shared link may have been turned off." />;
  return (
    <TripWorkspace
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
        planning: trip.document.planning,
      }}
    />
  );
}
