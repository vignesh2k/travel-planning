"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { type ActiveTrip, findActiveTrip, nextTrip } from "@/lib/active-trip";
import type { TripSummary } from "@/lib/types";

/** "Day 3 in Lisbon — open today" pill on home, computed in the viewer's timezone after mount. */
export function TodayBanner({ trips }: { trips: TripSummary[] }) {
  const [state, setState] = useState<{ active: ActiveTrip | null; soon: ReturnType<typeof nextTrip> } | null>(null);
  useEffect(() => {
    const now = new Date();
    const active = findActiveTrip(trips, now);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- date must be read on the client
    setState({ active, soon: active ? null : nextTrip(trips, now) });
  }, [trips]);

  const soon = state?.soon && state.soon.daysUntil <= 14 ? state.soon : null;
  const content = state?.active
    ? { href: `/trip/${state.active.trip.slug}?day=${state.active.dayNumber}`, kicker: "Today", text: `Day ${state.active.dayNumber} of ${state.active.totalDays} in ${state.active.trip.destination.split(",")[0]}`, cta: "Open today →" }
    : soon
      ? { href: `/trip/${soon.trip.slug}`, kicker: "Coming up", text: `${soon.trip.destination.split(",")[0]} in ${soon.daysUntil} day${soon.daysUntil === 1 ? "" : "s"}`, cta: "Review plan →" }
      : null;

  return (
    <AnimatePresence>
      {content && (
        <motion.div
          initial={{ opacity: 0, y: -14, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 22, delay: 0.6 }}
          className="mb-6 flex justify-center"
        >
          <Link
            href={content.href}
            className="group inline-flex items-center gap-3 rounded-full border border-amber-600/30 bg-white/80 py-1.5 pl-1.5 pr-4 text-[13px] shadow-[0_10px_30px_-18px_rgba(201,100,66,0.7)] backdrop-blur transition-colors hover:border-amber-600/60"
          >
            <span className="relative rounded-full bg-amber-600 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white">
              <span className="absolute inset-0 animate-ping rounded-full bg-amber-500/40" aria-hidden />
              <span className="relative">{content.kicker}</span>
            </span>
            <span className="text-ink-700">{content.text}</span>
            <span className="font-semibold text-amber-700 transition-transform group-hover:translate-x-0.5">{content.cta}</span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
