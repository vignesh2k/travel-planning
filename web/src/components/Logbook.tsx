"use client";

import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import Link from "next/link";
import { useState } from "react";

import { deleteTrip } from "@/lib/client-api";
import type { TripSummary } from "@/lib/types";

function coord(lat: number | null, lng: number | null) {
  if (lat == null || lng == null) return null;
  return `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? "N" : "S"} · ${Math.abs(lng).toFixed(1)}° ${lng >= 0 ? "E" : "W"}`;
}

function when(t: TripSummary) {
  const d = new Date(t.start_date ? `${t.start_date}T12:00:00` : t.created_at);
  return d.toLocaleDateString(undefined, { month: "short", year: "numeric", ...(t.start_date ? { day: "numeric" } : {}) });
}

/** Card that tilts toward the cursor with a soft glare. */
function TiltCard({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rx = useSpring(useTransform(my, [0, 1], [7, -7]), { stiffness: 250, damping: 20 });
  const ry = useSpring(useTransform(mx, [0, 1], [-9, 9]), { stiffness: 250, damping: 20 });
  const glare = useTransform([mx, my] as never, ([x, y]: number[]) => `radial-gradient(circle at ${x * 100}% ${y * 100}%, rgba(255,255,255,0.65), transparent 55%)`);
  if (reduce) return <>{children}</>;
  return (
    <motion.div
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 700 }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width);
        my.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => {
        mx.set(0.5);
        my.set(0.5);
      }}
      className="relative"
    >
      {children}
      <motion.span className="pointer-events-none absolute inset-0 rounded-card opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: glare }} />
    </motion.div>
  );
}

export function Logbook({ trips: initial }: { trips: TripSummary[] }) {
  const [trips, setTrips] = useState(initial);
  const [confirming, setConfirming] = useState<string | null>(null);

  if (!trips.length) return null;

  const remove = async (slug: string) => {
    const before = trips;
    setTrips((t) => t.filter((x) => x.slug !== slug));
    setConfirming(null);
    try {
      await deleteTrip(slug);
    } catch {
      setTrips(before);
    }
  };

  return (
    <section className="mx-auto w-full max-w-[1040px] px-5 pb-16">
      <h2 className="mb-4 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-ink-300">
        <span>Logbook</span>
        <span className="h-px flex-1 bg-ink-900/10" />
        <span>{trips.length}</span>
      </h2>
      <motion.ul
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.04, delayChildren: 0.5 } } }}
      >
        <AnimatePresence initial={false}>
          {trips.map((t) => (
            <motion.li
              key={t.slug}
              layout
              variants={{ hidden: { opacity: 0, y: 24, scale: 0.94 }, show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 260, damping: 22 } } }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="group relative"
            >
              <TiltCard>
              <Link
                href={`/trip/${t.slug}`}
                className="block rounded-card border border-ink-900/8 bg-white/70 p-4 transition-[transform,box-shadow,border-color] duration-200 hover:border-ink-900/15 hover:shadow-[0_14px_30px_-18px_rgba(31,26,20,0.4)]"
              >
                <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-300">{coord(t.centroid_lat, t.centroid_lng) ?? "—"}</p>
                <h3 className="mt-1 truncate pr-8 font-serif text-[26px] leading-tight text-ink-900">{t.destination.split(",")[0]}</h3>
                <p className="mt-0.5 text-[12.5px] text-ink-500">
                  {t.days} day{t.days === 1 ? "" : "s"} · {when(t)}
                </p>
              </Link>
              </TiltCard>
              <button
                type="button"
                onClick={() => (confirming === t.slug ? remove(t.slug) : setConfirming(t.slug))}
                onBlur={() => setConfirming(null)}
                aria-label={confirming === t.slug ? `Confirm delete ${t.destination}` : `Delete ${t.destination}`}
                className={`absolute right-3 top-3 rounded-full px-2 py-1 text-[11px] transition-all ${
                  confirming === t.slug
                    ? "bg-rose-500 text-white opacity-100"
                    : "text-ink-300 opacity-0 hover:bg-cream-100 hover:text-ink-700 focus:opacity-100 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100"
                }`}
              >
                {confirming === t.slug ? "Delete?" : "✕"}
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </section>
  );
}
