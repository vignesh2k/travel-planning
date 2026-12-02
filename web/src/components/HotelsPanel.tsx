"use client";

import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { fetchHotels } from "@/lib/hotels-api";
import type { Hotel, Neighborhood } from "@/lib/types";

import { ReviewLinks } from "./ReviewLinks";

const spring = { type: "spring" as const, stiffness: 320, damping: 28 };
const LOADING_LINES = ["Reading your itinerary…", "Scouting neighbourhoods…", "Shortlisting hotels…", "Lining up Booking links…"];
const MIN_ADULTS = 1;
const MAX_ADULTS = 10;

function stayDates(startDate: string | null, days: number): string | null {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const start = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + Math.max(1, days));
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${fmt(start)} – ${fmt(end)}`;
}

function AdultsStepper({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  const [dir, setDir] = useState(1);
  const step = (d: number) => {
    const next = Math.min(MAX_ADULTS, Math.max(MIN_ADULTS, value + d));
    if (next === value) return;
    setDir(d);
    onChange(next);
  };
  const btn =
    "grid size-7 place-items-center rounded-full text-[15px] leading-none text-ink-700 transition-colors hover:bg-cream-100 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-30";
  return (
    <div className="inline-flex h-9 items-center gap-1 rounded-full border border-ink-900/10 bg-white px-1 shadow-sm" role="group" aria-label="Adults">
      <motion.button type="button" whileTap={{ scale: 0.85 }} className={btn} onClick={() => step(-1)} disabled={disabled || value <= MIN_ADULTS} aria-label="Fewer adults">
        −
      </motion.button>
      <span className="relative flex h-6 w-[4.75rem] items-center justify-center overflow-hidden text-[12.5px] text-ink-700">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.span
            key={value}
            custom={dir}
            variants={{
              enter: (d: number) => ({ y: d > 0 ? 14 : -14, opacity: 0 }),
              center: { y: 0, opacity: 1 },
              exit: (d: number) => ({ y: d > 0 ? -14 : 14, opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={spring}
            className="inline-block font-semibold tabular-nums text-ink-900"
          >
            {value}
          </motion.span>
        </AnimatePresence>
        <span className="ml-1">{value === 1 ? "adult" : "adults"}</span>
      </span>
      <motion.button type="button" whileTap={{ scale: 0.85 }} className={btn} onClick={() => step(1)} disabled={disabled || value >= MAX_ADULTS} aria-label="More adults">
        +
      </motion.button>
    </div>
  );
}

function BedMark({ animate }: { animate: boolean }) {
  return (
    <motion.div
      className="relative grid size-16 place-items-center rounded-full bg-amber-600/10"
      animate={animate ? { y: [0, -5, 0] } : undefined}
      transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      aria-hidden
    >
      {animate && (
        <motion.span
          className="absolute inset-0 rounded-full border border-amber-600/30"
          animate={{ scale: [1, 1.35], opacity: [0.6, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <svg viewBox="0 0 32 32" className="size-8 text-amber-600" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 25V8" />
        <path d="M4 19h24v6" />
        <path d="M28 19v-3a4 4 0 0 0-4-4H14v7" />
        <circle cx="9" cy="14.5" r="2.5" />
      </svg>
      {animate && (
        <motion.span
          className="absolute -right-1 -top-1 font-serif text-[13px] italic text-amber-700"
          animate={{ opacity: [0, 1, 0], y: [4, -6, -12], x: [0, 3, 6] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeOut" }}
        >
          z
        </motion.span>
      )}
    </motion.div>
  );
}

function BookingButton({ href, name }: { href: string; name: string }) {
  return (
    <motion.a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={`Check availability for ${name} on Booking.com`}
      whileHover={{ y: -2, scale: 1.03 }}
      whileTap={{ scale: 0.94 }}
      transition={spring}
      onClick={(e) => e.stopPropagation()}
      className="group/book relative inline-flex h-7 items-center gap-1.5 overflow-hidden rounded-full bg-[#003580] px-3 text-[11.5px] font-semibold text-white shadow-sm"
    >
      <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-white/25 opacity-0 transition-all duration-700 ease-out group-hover/book:left-[120%] group-hover/book:opacity-100" aria-hidden />
      <span className="font-bold tracking-tight">
        Booking<span className="text-[#5bb4ff]">.com</span>
      </span>
      <span className="inline-block transition-transform duration-300 group-hover/book:-translate-y-0.5 group-hover/book:translate-x-0.5" aria-hidden>
        ↗
      </span>
    </motion.a>
  );
}

function HotelRow({ hotel, destination, index }: { hotel: Hotel; destination: string; index: number }) {
  return (
    <motion.li
      variants={{
        hidden: { opacity: 0, x: -14, filter: "blur(4px)" },
        show: { opacity: 1, x: 0, filter: "blur(0px)", transition: { ...spring, delay: index * 0.02 } },
      }}
      whileHover={{ x: 3 }}
      transition={spring}
      className="group relative -mx-2 rounded-xl px-2 py-2.5 transition-colors hover:bg-cream-100/70"
    >
      <span className="absolute inset-y-3 left-0 w-0.5 origin-top scale-y-0 rounded-full bg-amber-600 transition-transform duration-300 group-hover:scale-y-100" aria-hidden />
      <p className="text-[13.5px] font-medium text-ink-900">{hotel.name}</p>
      {hotel.description && <p className="mt-0.5 text-[12.5px] leading-snug text-ink-500">{hotel.description}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {hotel.booking_url && <BookingButton href={hotel.booking_url} name={hotel.name} />}
        <ReviewLinks name={hotel.name} destination={destination} compact />
      </div>
    </motion.li>
  );
}

function NeighborhoodCard({ n, index, destination }: { n: Neighborhood; index: number; destination: string }) {
  return (
    <motion.article
      layout="position"
      variants={{
        hidden: { opacity: 0, y: 28, scale: 0.96, rotateX: -10 },
        show: { opacity: 1, y: 0, scale: 1, rotateX: 0, transition: { ...spring, staggerChildren: 0.06, delayChildren: 0.12 } },
      }}
      exit={{ opacity: 0, scale: 0.96, filter: "blur(4px)", transition: { duration: 0.18 } }}
      whileHover={{ y: -3 }}
      style={{ transformPerspective: 900 }}
      className="group/card relative overflow-hidden rounded-card border border-ink-900/8 bg-white/80 p-4 shadow-[0_1px_0_rgba(31,26,20,0.04)] backdrop-blur transition-[border-color,box-shadow] duration-300 hover:border-amber-600/30 hover:shadow-[0_16px_36px_-22px_rgba(201,100,66,0.55)]"
    >
      <header className="mb-2 flex items-baseline gap-3">
        <motion.span
          variants={{ hidden: { scale: 0, rotate: -90 }, show: { scale: 1, rotate: 0 } }}
          transition={{ type: "spring", stiffness: 420, damping: 18 }}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-cream-100 font-mono text-[12px] text-ink-700 transition-colors duration-300 group-hover/card:bg-amber-600 group-hover/card:text-white"
        >
          {index + 1}
        </motion.span>
        <div className="min-w-0">
          <motion.h4 variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }} className="font-serif text-[21px] leading-tight text-ink-900">
            {n.label}
          </motion.h4>
          <motion.p variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-300">
            {n.hotels.length} {n.hotels.length === 1 ? "hotel" : "hotels"}
          </motion.p>
        </div>
      </header>
      {n.description && (
        <motion.p variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }} className="mb-2 text-[13.5px] leading-[1.5] text-ink-700">
          {n.description}
        </motion.p>
      )}
      <motion.ul className="divide-y divide-ink-900/6" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.18 } } }}>
        {n.hotels.map((h, i) => (
          <HotelRow key={h.name} hotel={h} destination={destination} index={i} />
        ))}
      </motion.ul>
    </motion.article>
  );
}

function SkeletonCard({ index }: { index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }}
      transition={{ ...spring, delay: index * 0.08 }}
      className="rounded-card border border-dashed border-ink-900/10 bg-white/40 p-4"
    >
      <div className="mb-3 flex items-center gap-3">
        <span className="atlas-shimmer size-8 rounded-full" />
        <div className="atlas-shimmer h-5 w-36 rounded" />
      </div>
      <div className="atlas-shimmer h-3 w-11/12 rounded" />
      <div className="mt-4 space-y-3">
        {[0, 1].map((i) => (
          <div key={i}>
            <div className="atlas-shimmer h-3.5 w-1/2 rounded" />
            <div className="atlas-shimmer mt-1.5 h-3 w-3/4 rounded" />
            <div className="mt-2 flex gap-1">
              <div className="atlas-shimmer h-7 w-24 rounded-full" />
              <div className="atlas-shimmer h-7 w-9 rounded-full" />
              <div className="atlas-shimmer h-7 w-9 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function LoadingTicker() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => Math.min(n + 1, LOADING_LINES.length - 1)), 2600);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex items-center gap-2 text-[12px] text-ink-500" aria-live="polite">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-500 opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-amber-600" />
      </span>
      <span className="relative h-4 flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={i}
            initial={{ y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -14, opacity: 0 }}
            transition={spring}
            className="absolute inset-0 whitespace-nowrap"
          >
            {LOADING_LINES[i]}
          </motion.span>
        </AnimatePresence>
      </span>
    </div>
  );
}

export function HotelsPanel({
  slug,
  destination,
  days,
  startDate,
  neighborhoods,
  canEdit,
  onChange,
}: {
  slug: string | null;
  destination: string;
  days: number;
  startDate: string | null;
  neighborhoods: Neighborhood[];
  canEdit: boolean;
  onChange: (n: Neighborhood[]) => void;
}) {
  const reduce = useReducedMotion() ?? false;
  const [adults, setAdults] = useState(2);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [batch, setBatch] = useState(0);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const canFetch = canEdit && !!slug;
  const has = neighborhoods.length > 0;
  const dates = stayDates(startDate, days);
  const hotelCount = neighborhoods.reduce((n, x) => n + x.hotels.length, 0);

  const run = async () => {
    if (!slug || loading) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchHotels(slug, adults, c.signal);
      if (c.signal.aborted) return;
      setBatch((b) => b + 1);
      onChange(next);
    } catch (e) {
      if (!c.signal.aborted) setError(e instanceof Error ? e.message : "Couldn't find hotels");
    } finally {
      if (ctrl.current === c) setLoading(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        className="space-y-3"
        aria-busy={loading}
      >
        <header className="flex flex-wrap items-end justify-between gap-2 px-1">
          <div>
            <h3 className="font-serif text-[24px] leading-tight text-ink-900">Where to stay</h3>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-300">
              {[has ? `${neighborhoods.length} areas · ${hotelCount} hotels` : null, dates].filter(Boolean).join(" · ") || destination}
            </p>
          </div>
          <AnimatePresence>
            {canFetch && has && (
              <motion.div
                key="refresh"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={spring}
                className="flex items-center gap-1.5"
              >
                <AdultsStepper value={adults} onChange={setAdults} disabled={loading} />
                <motion.button
                  type="button"
                  onClick={run}
                  disabled={loading}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.94 }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-900/10 bg-white px-3.5 text-[12.5px] font-semibold text-ink-900 shadow-sm hover:border-ink-900/25 disabled:cursor-wait disabled:opacity-70"
                >
                  <motion.span
                    aria-hidden
                    animate={loading && !reduce ? { rotate: 360 } : { rotate: 0 }}
                    transition={loading ? { duration: 0.9, repeat: Infinity, ease: "linear" } : spring}
                    className="inline-block"
                  >
                    ↻
                  </motion.span>
                  {loading ? "Refreshing" : "Refresh"}
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <AnimatePresence>
          {error && (
            <motion.div
              key="err"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto", x: [0, -6, 6, -3, 3, 0] }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4 }}
              className="overflow-hidden"
            >
              <p className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-[12.5px] text-rose-500" role="alert">
                {error}
                {canFetch && (
                  <button type="button" onClick={run} className="shrink-0 font-semibold underline-offset-2 hover:underline">
                    Try again
                  </button>
                )}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          {!has && loading ? (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              <LoadingTicker />
              {[0, 1, 2].map((i) => (
                <SkeletonCard key={i} index={i} />
              ))}
            </motion.div>
          ) : has ? (
            <motion.div
              key={`results-${batch}`}
              className="relative space-y-3"
              initial="hidden"
              animate="show"
              exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.12 } } }}
            >
              <motion.div
                className="space-y-3"
                animate={{ opacity: loading ? 0.45 : 1, filter: loading ? "blur(1.5px) saturate(0.7)" : "blur(0px) saturate(1)" }}
                transition={{ duration: 0.3 }}
              >
                {neighborhoods.map((n, i) => (
                  <NeighborhoodCard key={n.label} n={n} index={i} destination={destination} />
                ))}
              </motion.div>
              <AnimatePresence>
                {loading && (
                  <motion.div
                    key="overlay"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={spring}
                    className="pointer-events-none absolute inset-x-0 top-2 flex justify-center"
                  >
                    <div className="rounded-full border border-ink-900/8 bg-white/95 px-4 py-2 shadow-[0_10px_30px_-16px_rgba(31,26,20,0.5)] backdrop-blur">
                      <LoadingTicker />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <motion.p variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} className="px-1 text-[11px] leading-snug text-ink-300">
                Suggestions from Atlas — check availability and prices on Booking.com before you commit.
              </motion.p>
            </motion.div>
          ) : canFetch ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={spring}
              className="flex flex-col items-center gap-4 rounded-card border border-ink-900/8 bg-white/70 px-5 py-8 text-center"
            >
              <BedMark animate={!reduce} />
              <div className="max-w-xs">
                <p className="font-serif text-[20px] leading-tight text-ink-900">Find a base for {destination.split(",")[0]}</p>
                <p className="mt-1 text-[13px] leading-snug text-ink-500">
                  Atlas picks the neighbourhoods that fit your itinerary and a few hotels in each, with Booking.com links
                  {dates ? ` prefilled for ${dates}` : ""}.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <AdultsStepper value={adults} onChange={setAdults} disabled={loading} />
                <motion.button
                  type="button"
                  onClick={run}
                  disabled={loading}
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.95 }}
                  transition={spring}
                  className="group/cta relative inline-flex h-9 items-center gap-2 overflow-hidden rounded-full bg-amber-600 px-4 text-[13px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(201,100,66,0.8)] hover:bg-amber-700"
                >
                  <span className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-white/25 transition-all duration-700 ease-out group-hover/cta:left-[120%]" aria-hidden />
                  Find places to stay
                  <motion.span aria-hidden className="inline-block" animate={reduce ? undefined : { x: [0, 3, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>
                    →
                  </motion.span>
                </motion.button>
              </div>
            </motion.div>
          ) : (
            <motion.p
              key="quiet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-card border border-dashed border-ink-900/10 px-4 py-6 text-center text-[13px] text-ink-300"
            >
              No places to stay picked for this trip yet.
            </motion.p>
          )}
        </AnimatePresence>
      </motion.section>
    </MotionConfig>
  );
}
