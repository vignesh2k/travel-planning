import { redirect } from "next/navigation";

import { NotFound } from "@/components/NotFound";
import { TripWorkspace } from "@/components/TripWorkspace";
import { initialDesktop } from "@/lib/server-device";
import { requireUser } from "@/server/auth";
import { getTrip } from "@/server/trips";

export default async function TripPage({ params, searchParams }: PageProps<"/trip/[slug]">) {
  const { slug } = await params;
  const { day } = (await searchParams) as { day?: string };
  const user = await requireUser();
  if (user instanceof Response) {
    if (user.status === 401) redirect("/auth/signin");
    return <NotFound title="No access" body="This account isn't on the Atlas guest list yet." />;
  }

  const trip = await getTrip(slug, user.id);
  if (!trip) return <NotFound title="Trip not found" body="It may have been deleted, or the link is wrong." />;

  const initialDay = day && /^\d+$/.test(day) ? Number(day) : null;
  return (
    <TripWorkspace
      initialDesktop={await initialDesktop()}
      initialDay={initialDay}
      trip={{
        slug: trip.slug,
        destination: trip.destination,
        days: trip.days,
        startDate: trip.start_date,
        itinerary: trip.document.itinerary,
        places: trip.document.places,
        restaurants: trip.document.restaurants,
        isOwner: trip.is_owner,
        isSaved: trip.is_saved,
        shareToken: trip.share_token,
        neighborhoods: trip.document.neighborhoods,
        staySearch: trip.document.stay_search,
        planning: trip.document.planning,
      }}
    />
  );
}
