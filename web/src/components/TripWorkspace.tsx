"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { refine, saveTrip } from "@/lib/client-api";
import { placeDay } from "@/lib/place-day";
import type { ItineraryDay, Place } from "@/lib/types";

import { DayCard, DaySkeleton } from "./DayCard";
import { type MapPlace, PlaceMap } from "./PlaceMap";
import { RefineBar } from "./RefineBar";
import { ShareButton } from "./ShareButton";
import { Sheet } from "./Sheet";
import { StatusTicker } from "./StatusTicker";

export interface WorkspaceTrip {
  slug: string | null;
  destination: string;
  days: number;
  startDate: string | null;
  itinerary: ItineraryDay[];
  places: Place[];
  restaurants: string[][];
  isOwner: boolean;
  isSaved: boolean;
  shareToken: string | null;
}

export interface LiveState {
  phase: "idle" | "streaming" | "done" | "error";
  status: string;
  error?: string;
}

function dayDate(start: string | null, n: number): string | null {
  if (!start) return null;
  const d = new Date(`${start}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + n - 1);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

function useIsDesktop() {
  const [desktop, setDesktop] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

export function TripWorkspace({
  trip,
  live,
  readOnly = false,
  onRetry,
  initialDay = null,
}: {
  trip: WorkspaceTrip;
  live?: LiveState;
  readOnly?: boolean;
  onRetry?: () => void;
  initialDay?: number | null;
}) {
  const [edited, setEdited] = useState<Pick<WorkspaceTrip, "itinerary" | "places" | "restaurants"> | null>(null);
  const itinerary = edited?.itinerary ?? trip.itinerary;
  const places = edited?.places ?? trip.places;
  const restaurants = edited?.restaurants ?? trip.restaurants;

  const [activeDay, setActiveDay] = useState<number | null>(initialDay);
  const [selected, setSelected] = useState<string | null>(null);
  const [hoverText, setHoverText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [saved, setSaved] = useState(trip.isSaved);
  const [sheetHeight, setSheetHeight] = useState(0);
  const desktop = useIsDesktop();
  const listRef = useRef<HTMLDivElement>(null);

  const streaming = live?.phase === "streaming";
  const failed = live?.phase === "error";
  const canEdit = !readOnly && trip.isOwner && !!trip.slug && !streaming;

  const mapPlaces = useMemo<MapPlace[]>(
    () =>
      places
        .filter((p): p is Place & { lat: number; lng: number } => p.lat != null && p.lng != null)
        .map((p) => ({ ...p, dayNumber: placeDay(p, itinerary) })),
    [places, itinerary],
  );

  const unpinned = useMemo(() => places.filter((p) => p.lat == null || p.lng == null), [places]);

  const padding = useMemo(
    () => (desktop ? { top: 70, right: 70, bottom: 70, left: 70 } : { top: 60, right: 30, bottom: Math.max(sheetHeight, 120) + 20, left: 30 }),
    [desktop, sheetHeight],
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const focusDay = useCallback((n: number | null) => {
    setActiveDay(n);
    setSelected(null);
    if (n != null) listRef.current?.querySelector(`[data-day="${n}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    else listRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const onPin = useCallback(
    (name: string) => {
      if (!name) return setSelected(null);
      setSelected(name);
      const p = mapPlaces.find((x) => x.name === name);
      if (p?.dayNumber != null) {
        setActiveDay(p.dayNumber);
        listRef.current?.querySelector(`[data-day="${p.dayNumber}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [mapPlaces],
  );

  const onRefine = async (instruction: string) => {
    if (!trip.slug) return;
    setBusy(true);
    try {
      const { document, summary } = await refine(trip.slug, instruction);
      setEdited({ itinerary: document.itinerary, places: document.places, restaurants: document.restaurants });
      setToast({ text: summary, tone: "ok" });
    } catch (e) {
      setToast({ text: e instanceof Error ? e.message : "That edit failed", tone: "err" });
    } finally {
      setBusy(false);
    }
  };

  const onSave = async () => {
    if (!trip.slug) return;
    setSaved(true);
    try {
      await saveTrip(trip.slug);
      setToast({ text: "Saved to your logbook", tone: "ok" });
    } catch {
      setSaved(false);
      setToast({ text: "Couldn't save — try again", tone: "err" });
    }
  };

  const expectedDays = Math.max(trip.days, itinerary.length);
  const pendingDays = streaming ? Array.from({ length: Math.max(0, expectedDays - itinerary.length) }, (_, i) => itinerary.length + i + 1) : [];

  const region = trip.destination.split(",").slice(1).join(",").trim();
  const subtitle = [
    region || null,
    `${expectedDays || "–"} day${expectedDays === 1 ? "" : "s"}`,
    trip.startDate ? `from ${dayDate(trip.startDate, 1)}` : null,
    mapPlaces.length ? `${mapPlaces.length} places` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const header = (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {!readOnly && (
            <Link href="/" className="mb-1 inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-[0.18em] text-ink-300 hover:text-amber-700">
              ← Atlas
            </Link>
          )}
          <motion.h1 layoutId="trip-title" className="truncate font-serif text-[34px] leading-[1.05] text-ink-900 lg:text-[40px]">
            {trip.destination.split(",")[0] || "Planning…"}
          </motion.h1>
          <p className="mt-1 text-[13px] text-ink-500">{subtitle}</p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 items-center gap-1.5 pt-5">
            <ShareButton slug={trip.slug!} initialToken={trip.shareToken} />
            <AnimatePresence initial={false}>
              {!saved && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, width: 0, paddingInline: 0 }}
                  onClick={onSave}
                  className="h-8 overflow-hidden whitespace-nowrap rounded-full bg-amber-600 px-3.5 text-[12.5px] font-semibold text-white shadow-sm hover:bg-amber-700"
                >
                  Save trip
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
      {streaming && <StatusTicker message={live?.status ?? ""} />}
      {itinerary.length > 0 && (
        <LayoutGroup id="day-tabs">
          <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" aria-label="Days">
            {[null, ...itinerary.map((d) => d.number)].map((n) => {
              const active = activeDay === n;
              return (
                <button
                  key={n ?? "all"}
                  type="button"
                  onClick={() => focusDay(n)}
                  className={`relative h-8 shrink-0 rounded-full px-3 text-[12.5px] font-medium transition-colors ${active ? "text-white" : "text-ink-500 hover:text-ink-900"}`}
                >
                  {active && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-ink-900" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <span className="relative">{n == null ? "All days" : `Day ${n}`}</span>
                </button>
              );
            })}
          </nav>
        </LayoutGroup>
      )}
    </div>
  );

  const body = (
    <div ref={listRef} className="space-y-3 pb-6">
      {failed && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-card border border-rose-500/30 bg-rose-500/5 p-4 text-[14px] text-ink-700">
          <p className="font-medium text-rose-500">The plan stopped early.</p>
          <p className="mt-1">{live?.error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="mt-3 rounded-full bg-ink-900 px-4 py-1.5 text-[13px] font-medium text-white">
              Try again
            </button>
          )}
        </motion.div>
      )}
      {!streaming && !failed && itinerary.length === 0 && (
        <div className="rounded-card border border-ink-900/10 bg-white/60 p-5 text-[14px] text-ink-500">
          This plan didn&apos;t finish generating.{" "}
          <Link href="/" className="font-medium text-amber-700 underline underline-offset-2">
            Start a new one
          </Link>
          .
        </div>
      )}
      <AnimatePresence initial={false}>
        {itinerary.map((d) => (
          <div key={`day-${d.number}`} data-day={d.number} className="scroll-mt-3">
            <DayCard
              day={d}
              date={dayDate(trip.startDate, d.number)}
              active={activeDay === d.number}
              onSelect={() => setActiveDay((cur) => (cur === d.number ? null : d.number))}
              onHoverText={setHoverText}
            />
          </div>
        ))}
        {pendingDays.map((n) => (
          <DaySkeleton key={`skeleton-${n}`} number={n} />
        ))}
      </AnimatePresence>
      {restaurants.length > 0 && (
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-card border border-ink-900/8 bg-white/70 p-4">
          <h3 className="mb-2 font-serif text-[22px] text-ink-900">Where to eat</h3>
          <ul className="divide-y divide-ink-900/6">
            {restaurants.map(([name, area, mustTry], i) => (
              <li key={`${name}-${i}`} className="flex items-baseline justify-between gap-3 py-2 text-[13.5px]">
                <span className="min-w-0">
                  <span className="font-medium text-ink-900">{name}</span>
                  {mustTry && <span className="text-ink-500"> — {mustTry}</span>}
                </span>
                {area && <span className="shrink-0 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-300">{area}</span>}
              </li>
            ))}
          </ul>
        </motion.section>
      )}
      {unpinned.length > 0 && !streaming && (
        <section className="rounded-card border border-dashed border-ink-900/10 p-4">
          <h3 className="mb-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-300">Also on this trip · not on the map</h3>
          <ul className="flex flex-wrap gap-1.5">
            {unpinned.map((p) => (
              <li key={p.name} title={p.description} className="rounded-full bg-cream-100 px-2.5 py-1 text-[12.5px] text-ink-700">
                {p.name.split(",")[0]}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 overflow-hidden bg-cream-50 lg:grid lg:grid-cols-[minmax(400px,460px)_1fr]">
      {desktop ? (
        <aside className="relative z-10 flex h-full min-h-0 flex-col border-r border-ink-900/8 bg-cream-50">
          <div className="border-b border-ink-900/6 px-6 pb-3 pt-6">{header}</div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4">{body}</div>
          {canEdit && <div className="border-t border-ink-900/6 bg-cream-50/90 p-4 backdrop-blur">{<RefineBar onSubmit={onRefine} busy={busy} />}</div>}
        </aside>
      ) : (
        <Sheet header={header} onHeightChange={setSheetHeight}>
          {body}
        </Sheet>
      )}

      <main className="absolute inset-0 lg:relative">
        <PlaceMap places={mapPlaces} activeDay={activeDay} selected={selected} hoverText={hoverText} padding={padding} onSelect={onPin} />
        {streaming && mapPlaces.length === 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-full bg-white/90 px-4 py-2 text-[13px] text-ink-500 shadow-lg backdrop-blur"
            >
              Finding places…
            </motion.div>
          </div>
        )}
      </main>

      {!desktop && canEdit && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-cream-50 via-cream-50/95 to-transparent px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-6">
          <RefineBar onSubmit={onRefine} busy={busy} />
        </div>
      )}

      <div className="pointer-events-none fixed inset-x-0 top-4 z-40 flex justify-center px-4">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.text}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              role="status"
              className={`max-w-[440px] rounded-2xl px-4 py-2.5 text-[13px] leading-snug shadow-xl ${toast.tone === "ok" ? "bg-ink-900 text-white" : "bg-rose-500 text-white"}`}
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
