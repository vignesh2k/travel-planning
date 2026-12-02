"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { refine, saveTrip } from "@/lib/client-api";
import type { StayResults } from "@/lib/hotels-api";
import { placeDay } from "@/lib/place-day";
import type { Alternative, ItineraryDay, Neighborhood, Place, StaySearch, TripPlanningState } from "@/lib/types";

import { AnimatedNumber } from "./AnimatedNumber";
import { BudgetPanel } from "./BudgetPanel";
import { ChecklistPanel } from "./ChecklistPanel";
import { DateChip } from "./DateChip";
import { DayCard, DaySkeleton } from "./DayCard";
import { type GhostPin, type MapPlace, PlaceMap } from "./PlaceMap";
import { GuideDialog } from "./GuideDialog";
import { HotelsPanel } from "./HotelsPanel";
import { RefineBar } from "./RefineBar";
import { Restaurants } from "./Restaurants";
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
  neighborhoods: Neighborhood[];
  staySearch?: StaySearch;
  planning?: TripPlanningState;
}

type Tab = "plan" | "stay" | "budget" | "checklist";
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: "plan", label: "Itinerary", icon: "🗺" },
  { key: "stay", label: "Stay", icon: "🛏" },
  { key: "budget", label: "Budget", icon: "💸" },
  { key: "checklist", label: "Checklist", icon: "✓" },
];

export interface LiveState {
  phase: "idle" | "streaming" | "done" | "error";
  status: string;
  error?: string;
  warning?: string;
}

function dayDate(start: string | null, n: number): string | null {
  if (!start) return null;
  const d = new Date(`${start}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + n - 1);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function useIsDesktop(initial: boolean) {
  const [desktop, setDesktop] = useState(initial);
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
  initialDesktop = true,
}: {
  trip: WorkspaceTrip;
  live?: LiveState;
  readOnly?: boolean;
  onRetry?: () => void;
  initialDay?: number | null;
  /** Server's guess from the user agent, so phones don't flash the desktop layout. */
  initialDesktop?: boolean;
}) {
  const [edited, setEdited] = useState<Pick<WorkspaceTrip, "itinerary" | "places" | "restaurants"> | null>(null);
  const itinerary = edited?.itinerary ?? trip.itinerary;
  const places = edited?.places ?? trip.places;
  const restaurants = edited?.restaurants ?? trip.restaurants;

  const [{ neighborhoods, stay_search: staySearch }, setStays] = useState<StayResults>({ neighborhoods: trip.neighborhoods, stay_search: trip.staySearch });
  const [planning, setPlanning] = useState<TripPlanningState | undefined>(trip.planning);
  const [startDate, setStartDate] = useState<string | null>(trip.startDate);
  const [tab, setTab] = useState<Tab>("plan");
  const [guideOpen, setGuideOpen] = useState(false);
  const [activeDay, setActiveDay] = useState<number | null>(initialDay);
  const [selected, setSelected] = useState<string | null>(null);
  const [hoverText, setHoverText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [saved, setSaved] = useState(trip.isSaved);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [flashDays, setFlashDays] = useState<Set<number>>(new Set());
  const [ghosts, setGhosts] = useState<GhostPin[]>([]);
  const desktop = useIsDesktop(initialDesktop);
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
    if (!flashDays.size) return;
    const t = setTimeout(() => setFlashDays(new Set()), 1800);
    return () => clearTimeout(t);
  }, [flashDays]);

  const onGhosts = useCallback(
    (alts: Alternative[]) =>
      setGhosts(alts.flatMap((a) => (a.lat != null && a.lng != null ? [{ name: a.name, lat: a.lat, lng: a.lng, label: a.name }] : []))),
    [],
  );

  const placesByDay = useMemo(() => {
    const m = new Map<number, Place[]>();
    for (const p of mapPlaces) if (p.dayNumber != null) m.set(p.dayNumber, [...(m.get(p.dayNumber) ?? []), p]);
    return m;
  }, [mapPlaces]);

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

  // Deep links like ?day=2 (e.g. from /today) scroll to that day once cards have rendered.
  useEffect(() => {
    if (initialDay == null) return;
    const t = window.setTimeout(
      () => listRef.current?.querySelector(`[data-day="${initialDay}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }),
      500,
    );
    return () => window.clearTimeout(t);
  }, [initialDay]);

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
      const before = new Map(itinerary.map((d) => [d.number, JSON.stringify(d)]));
      setFlashDays(new Set(document.itinerary.filter((d) => before.get(d.number) !== JSON.stringify(d)).map((d) => d.number)));
      setEdited({ itinerary: document.itinerary, places: document.places, restaurants: document.restaurants });
      setStays({ neighborhoods: document.neighborhoods, stay_search: document.stay_search });
      if (document.planning) setPlanning(document.planning);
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
  const subtitle = (
    <>
      {[region || null, `${expectedDays || "–"} day${expectedDays === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
      {mapPlaces.length > 0 && (
        <>
          {" · "}
          <AnimatedNumber value={mapPlaces.length} /> places
        </>
      )}
    </>
  );
  const progress = streaming ? Math.min(1, (itinerary.length + (mapPlaces.length ? 0.5 : 0)) / Math.max(1, expectedDays + 0.5)) : 1;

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
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-500">
            <span>{subtitle}</span>
            {!streaming && <DateChip slug={trip.slug} startDate={startDate} days={expectedDays} canEdit={canEdit} onChange={setStartDate} />}
          </div>
        </div>
        {!readOnly && trip.slug && !streaming && itinerary.length > 0 && (
          <div className="flex shrink-0 items-center gap-1.5 pt-5">
            <motion.button
              type="button"
              whileHover={{ y: -2, rotate: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setGuideOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink-900/10 bg-white px-3 text-[12.5px] font-medium text-ink-700 hover:border-ink-900/25"
              title="Build a printable PDF guide"
            >
              <span aria-hidden>📄</span>
              Guide
            </motion.button>
            {canEdit && <ShareButton slug={trip.slug} initialToken={trip.shareToken} />}
            <AnimatePresence initial={false}>
              {canEdit && !saved && (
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
      <AnimatePresence>
        {streaming && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="space-y-2">
            <StatusTicker message={live?.status ?? ""} />
            <div className="h-1 overflow-hidden rounded-full bg-ink-900/6">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-600"
                initial={{ width: "4%" }}
                animate={{ width: `${Math.max(4, progress * 100)}%` }}
                transition={{ type: "spring", stiffness: 60, damping: 18 }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {itinerary.length > 0 && !streaming && (
        <LayoutGroup id="section-tabs">
          <nav className={`grid gap-1 rounded-2xl bg-cream-100 p-1 ${readOnly ? "grid-cols-3" : "grid-cols-4"}`} aria-label="Trip sections">
            {TABS.filter((t) => !(readOnly && t.key === "budget")).map((t) => {
              const on = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setTab(t.key);
                    setSelected(null);
                    listRef.current?.closest(".overflow-y-auto")?.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className={`relative flex h-9 items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-semibold transition-colors ${on ? "text-ink-900" : "text-ink-500 hover:text-ink-900"}`}
                >
                  {on && <motion.span layoutId="section-pill" className="absolute inset-0 rounded-xl bg-white shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <motion.span className="relative" animate={on ? { scale: [1, 1.3, 1], rotate: [0, -10, 0] } : { scale: 1 }} transition={{ duration: 0.4 }} aria-hidden>
                    {t.icon}
                  </motion.span>
                  <span className="relative">{t.label}</span>
                </button>
              );
            })}
          </nav>
        </LayoutGroup>
      )}
      {itinerary.length > 0 && tab === "plan" && (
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

  const planBody = (
    <div className={`space-y-3 [perspective:1200px] ${busy ? "atlas-breathe" : ""}`}>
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
      <AnimatePresence>
        {live?.warning && (
          <motion.div
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            role="status"
            className="overflow-hidden rounded-card border border-amber-600/30 bg-amber-500/8 p-4 text-[13.5px] text-ink-700"
          >
            <span className="mr-1" aria-hidden>
              ⚠︎
            </span>
            {live.warning}
          </motion.div>
        )}
      </AnimatePresence>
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
              date={dayDate(startDate, d.number)}
              planning={planning}
              active={activeDay === d.number}
              flash={flashDays.has(d.number)}
              places={placesByDay.get(d.number) ?? []}
              destination={trip.destination}
              onSelect={() => setActiveDay((cur) => (cur === d.number ? null : d.number))}
              onHoverText={setHoverText}
              onPlace={onPin}
            />
          </div>
        ))}
        {pendingDays.map((n) => (
          <DaySkeleton key={`skeleton-${n}`} number={n} />
        ))}
      </AnimatePresence>
      {restaurants.length > 0 && (
        <Restaurants
          rows={restaurants}
          destination={trip.destination}
          slug={trip.slug}
          canEdit={canEdit}
          canExplore={!readOnly && !!trip.slug && !streaming}
          onRowsChange={(rows) => setEdited({ itinerary, places, restaurants: rows })}
          onGhosts={onGhosts}
          onToast={(text, tone) => setToast({ text, tone })}
        />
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

  const tabBody: Record<Tab, React.ReactNode> = {
    plan: planBody,
    stay: (
      <HotelsPanel
        slug={trip.slug}
        destination={trip.destination}
        days={trip.days}
        startDate={startDate}
        neighborhoods={neighborhoods}
        staySearch={staySearch}
        canEdit={canEdit}
        onChange={setStays}
      />
    ),
    budget: <BudgetPanel slug={trip.slug} destination={trip.destination} itinerary={itinerary} canEdit={canEdit} />,
    checklist: (
      <ChecklistPanel
        slug={trip.slug}
        days={expectedDays}
        startDate={startDate}
        itinerary={itinerary}
        places={places}
        restaurants={restaurants}
        neighborhoods={neighborhoods}
        planning={planning}
        canEdit={canEdit}
        onPlanningChange={setPlanning}
        onFocusDay={(n) => {
          setTab("plan");
          window.setTimeout(() => focusDay(n), 80);
        }}
      />
    ),
  };

  const body = (
    <div ref={listRef} className="pb-6">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={{ opacity: 0, x: 24, filter: "blur(4px)" }}
          animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, x: -24, filter: "blur(4px)" }}
          transition={{ type: "spring", stiffness: 380, damping: 34 }}
        >
          {tabBody[tab]}
        </motion.div>
      </AnimatePresence>
    </div>
  );

  return (
    <div className="fixed inset-0 overflow-hidden bg-cream-50 lg:grid lg:grid-cols-[minmax(400px,460px)_1fr]">
      {desktop ? (
        <motion.aside
          initial={{ x: -40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 220, damping: 28 }}
          className="relative z-10 flex h-full min-h-0 flex-col border-r border-ink-900/8 bg-cream-50 shadow-[12px_0_40px_-30px_rgba(31,26,20,0.5)]"
        >
          <div className="border-b border-ink-900/6 px-6 pb-3 pt-6">{header}</div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4">{body}</div>
          <AnimatePresence initial={false}>
            {canEdit && tab === "plan" && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden border-t border-ink-900/6 bg-cream-50/90 backdrop-blur"
              >
                <div className="p-4">
                  <RefineBar onSubmit={onRefine} busy={busy} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.aside>
      ) : (
        <Sheet header={header} onHeightChange={setSheetHeight}>
          {body}
        </Sheet>
      )}

      <main className="absolute inset-0 lg:relative">
        <PlaceMap
          places={mapPlaces}
          ghosts={ghosts}
          destination={trip.destination}
          activeDay={activeDay}
          selected={selected}
          hoverText={hoverText}
          padding={padding}
          spinning={streaming && mapPlaces.length === 0}
          onSelect={onPin}
        />
        {streaming && mapPlaces.length === 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-[13px] text-ink-500 shadow-lg backdrop-blur"
            >
              <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 2.4, ease: "linear" }} aria-hidden>
                🧭
              </motion.span>
              Scouting {trip.destination.split(",")[0] || "the map"}…
            </motion.div>
          </div>
        )}
      </main>

      {!desktop && canEdit && tab === "plan" && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-cream-50 via-cream-50/95 to-transparent px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-6">
          <RefineBar onSubmit={onRefine} busy={busy} />
        </div>
      )}

      {trip.slug && (
        <GuideDialog slug={trip.slug} destination={trip.destination} open={guideOpen} onClose={() => setGuideOpen(false)} isOwner={trip.isOwner} />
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
