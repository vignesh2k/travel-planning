"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

import { BrandIcon } from "@/components/BrandMark";
import { Contours } from "@/components/atlas/Contours";
import { GraticuleBg } from "@/components/atlas/GraticuleBg";
import type { TripSummary } from "@/lib/types";
import { useTripStream } from "@/lib/use-trip-stream";

import { Composer } from "./Composer";
import { Logbook } from "./Logbook";
import { TripWorkspace } from "./TripWorkspace";
import { UserButton } from "./UserButton";

export function HomeClient({ trips, email }: { trips: TripSummary[]; email: string }) {
  const { trip, start } = useTripStream();
  const [started, setStarted] = useState(false);
  const last = useRef<{ text: string; start_date?: string } | null>(null);
  const pathname = usePathname();
  // The stream rewrites the URL to /trip/{slug}; navigating back to "/" (e.g. "← Atlas")
  // keeps this component mounted, so derive the view from the path instead of `started` alone.
  const showTrip = started && !(pathname === "/" && trip.slug);

  const begin = (body: { text: string; start_date?: string }) => {
    last.current = body;
    setStarted(true);
    void start(body);
  };

  return (
    <LayoutGroup>
      <AnimatePresence mode="wait">
        {!showTrip ? (
          <motion.div key="home" exit={{ opacity: 0, scale: 0.985, filter: "blur(4px)" }} transition={{ duration: 0.25 }} className="relative min-h-[100dvh] overflow-x-hidden">
            <div className="pointer-events-none absolute inset-0 -z-0">
              <GraticuleBg opacity={0.05} />
              <Contours opacity={0.09} cx={14} cy={24} count={8} seed={1} className="atlas-drift-a" />
              <Contours opacity={0.08} cx={90} cy={66} count={9} seed={4} className="atlas-drift-c" />
            </div>
            <header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-8">
              <span className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em] text-ink-900">
                <BrandIcon className="size-[22px]" /> Atlas
              </span>
              <UserButton email={email} />
            </header>
            <main className="relative z-10 flex flex-col items-center px-5 pb-14 pt-[max(6vh,24px)] sm:pt-[12vh]">
              <Composer onSubmit={begin} />
            </main>
            <div className="relative z-10">
              <Logbook key={trips.map((t) => t.slug).join(",")} trips={trips} />
            </div>
          </motion.div>
        ) : (
          <motion.div key="trip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
            <TripWorkspace
              live={{ phase: trip.phase, status: trip.status, error: trip.error }}
              onRetry={() => last.current && begin(last.current)}
              trip={{
                slug: trip.slug,
                destination: trip.destination,
                days: trip.days,
                startDate: trip.startDate,
                itinerary: trip.itinerary,
                places: trip.places,
                restaurants: trip.restaurants,
                isOwner: true,
                isSaved: false,
                shareToken: null,
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutGroup>
  );
}
