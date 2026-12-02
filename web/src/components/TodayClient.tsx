"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { findActiveTrip, nextTrip } from "@/lib/active-trip";
import type { TripSummary } from "@/lib/types";

import { BrandIcon } from "./BrandMark";

/** Dates are compared in the viewer's own timezone, so this runs in the browser. */
export function TodayClient({ trips }: { trips: TripSummary[] }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [now] = useState(() => new Date());
  const active = useMemo(() => findActiveTrip(trips, now), [trips, now]);
  const upcoming = useMemo(() => (active ? null : nextTrip(trips, now)), [active, trips, now]);

  useEffect(() => {
    if (!active) return;
    const t = window.setTimeout(() => router.replace(`/trip/${active.trip.slug}?day=${active.dayNumber}`), reduce ? 0 : 900);
    return () => window.clearTimeout(t);
  }, [active, router, reduce]);

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-cream-50 px-6 text-center">
      <motion.div initial={{ scale: 0.6, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}>
        <BrandIcon className="h-12 w-12" />
      </motion.div>
      {active ? (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-amber-700">Today</p>
          <h1 className="mt-2 font-serif text-5xl text-ink-900">
            Day {active.dayNumber} in {active.trip.destination.split(",")[0]}
          </h1>
          <p className="mt-2 text-sm text-ink-500">Opening your plan…</p>
        </motion.div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="max-w-sm">
          <h1 className="font-serif text-5xl text-ink-900">No trip today</h1>
          {upcoming ? (
            <p className="mt-3 text-[15px] text-ink-500">
              <Link href={`/trip/${upcoming.trip.slug}`} className="font-semibold text-amber-700 underline underline-offset-2">
                {upcoming.trip.destination.split(",")[0]}
              </Link>{" "}
              starts in {upcoming.daysUntil} day{upcoming.daysUntil === 1 ? "" : "s"}.
            </p>
          ) : (
            <p className="mt-3 text-[15px] text-ink-500">Add start dates to a trip and it will open here on the day.</p>
          )}
          <Link href="/" className="mt-6 inline-block rounded-full bg-ink-900 px-5 py-2 text-sm font-semibold text-white">
            Back to Atlas
          </Link>
        </motion.div>
      )}
    </main>
  );
}
