"use client";

import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  CHECKLIST_FILTERS,
  NOTE_MAX,
  PLANNING_STATUSES,
  STATUS_LABEL,
  dismissCheck,
  ensurePlanning,
  filterCounts,
  listActivities,
  matchesFilter,
  restoreChecks,
  setNote,
  setStatus,
  type ChecklistFilter,
  type PlanningActivity,
} from "@/lib/planning";
import { savePlanning } from "@/lib/planning-api";
import { tripHealth, type HealthCheck, type HealthSeverity } from "@/lib/trip-health";
import type { ItineraryDay, Neighborhood, Place, PlanningStatusValue, TripPlanningState } from "@/lib/types";

import { AnimatedNumber } from "./AnimatedNumber";

const spring = { type: "spring" as const, stiffness: 380, damping: 32 };
const soft = { type: "spring" as const, stiffness: 220, damping: 26 };
const SAVE_DELAY = 600;

/** Colours per status (hex/rgba so motion can tween between them). */
export const STATUS_TONE: Record<PlanningStatusValue, { bg: string; fg: string; dot: string; glyph: string }> = {
  idea: { bg: "rgba(154,141,124,0.14)", fg: "#6b5f51", dot: "#9a8d7c", glyph: "✦" },
  maybe: { bg: "rgba(184,137,43,0.15)", fg: "#8a6516", dot: "#b8892b", glyph: "?" },
  needs_booking: { bg: "rgba(196,74,68,0.12)", fg: "#c44a44", dot: "#c44a44", glyph: "!" },
  booked: { bg: "rgba(58,138,90,0.14)", fg: "#2f7049", dot: "#3a8a5a", glyph: "✓" },
  paid: { bg: "rgba(58,138,90,1)", fg: "#ffffff", dot: "#2f7049", glyph: "✓" },
  skip: { bg: "rgba(31,26,20,0.05)", fg: "#9a8d7c", dot: "#d8ccb8", glyph: "–" },
};

const SEVERITY: Record<HealthSeverity, { label: string; color: string; wash: string }> = {
  good: { label: "Ready to travel", color: "#3a8a5a", wash: "rgba(58,138,90,0.10)" },
  watch: { label: "Worth a pass", color: "#c96442", wash: "rgba(201,100,66,0.10)" },
  risk: { label: "Needs attention", color: "#c44a44", wash: "rgba(196,74,68,0.10)" },
};

/** Small status dot, e.g. beside DayCard items: `<StatusDot status={activityStatus(planning, day, time, i)} />`. */
export function StatusDot({ status, className = "" }: { status: PlanningStatusValue; className?: string }) {
  return (
    <motion.span
      aria-label={STATUS_LABEL[status]}
      title={STATUS_LABEL[status]}
      initial={false}
      animate={{ backgroundColor: STATUS_TONE[status].dot, scale: [1.6, 1] }}
      transition={soft}
      className={`inline-block size-2 shrink-0 rounded-full ${className}`}
    />
  );
}

function StatusChip({ status, onClick, open }: { status: PlanningStatusValue; onClick?: () => void; open?: boolean }) {
  const tone = STATUS_TONE[status];
  const Tag = onClick ? motion.button : motion.span;
  return (
    <Tag
      layout
      {...(onClick ? { type: "button" as const, onClick, "aria-expanded": open, whileTap: { scale: 0.92 }, whileHover: { y: -1 } } : {})}
      initial={false}
      animate={{ backgroundColor: tone.bg, color: tone.fg }}
      transition={spring}
      className="relative inline-flex h-6 shrink-0 items-center gap-1 overflow-hidden whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={status}
          initial={{ y: 12, opacity: 0, filter: "blur(2px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: -12, opacity: 0, filter: "blur(2px)" }}
          transition={spring}
          className="inline-flex items-center gap-1"
        >
          <span aria-hidden className="text-[10px]">{tone.glyph}</span>
          {STATUS_LABEL[status]}
        </motion.span>
      </AnimatePresence>
    </Tag>
  );
}

function ScoreRing({ score, severity }: { score: number; severity: HealthSeverity }) {
  const reduce = useReducedMotion();
  const s = SEVERITY[severity];
  return (
    <div className="relative grid size-[88px] shrink-0 place-items-center">
      {severity !== "good" && !reduce && (
        <motion.span
          aria-hidden
          className="absolute inset-1 rounded-full"
          animate={{ scale: [1, 1.12, 1], opacity: [0.5, 0, 0.5], backgroundColor: s.wash }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      <svg viewBox="0 0 88 88" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="44" cy="44" r="36" fill="none" stroke="rgba(31,26,20,0.07)" strokeWidth="7" />
        <motion.circle
          cx="44"
          cy="44"
          r="36"
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          initial={{ pathLength: 0, stroke: s.color }}
          animate={{ pathLength: Math.max(0.001, score / 100), stroke: s.color }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 60, damping: 16 }}
        />
      </svg>
      <div className="relative text-center leading-none">
        <span className="font-serif text-[28px] text-ink-900">
          <AnimatedNumber value={score} />
        </span>
        <span className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ink-300">score</span>
      </div>
    </div>
  );
}

const BAR_ORDER: PlanningStatusValue[] = ["paid", "booked", "needs_booking", "maybe", "idea", "skip"];

function StatusBar({ activities }: { activities: PlanningActivity[] }) {
  const total = activities.length || 1;
  const counts = Object.fromEntries(BAR_ORDER.map((s) => [s, activities.filter((a) => a.status === s).length]));
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-ink-900/6">
      {BAR_ORDER.map((s) => (
        <motion.div
          key={s}
          title={`${STATUS_LABEL[s]}: ${counts[s]}`}
          initial={{ width: 0 }}
          animate={{ width: `${(counts[s] / total) * 100}%`, backgroundColor: STATUS_TONE[s].dot }}
          transition={soft}
          className="h-full"
        />
      ))}
    </div>
  );
}

function Metric({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <motion.div
      variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
      className="rounded-xl bg-cream-50 px-2.5 py-2"
    >
      <div className="font-serif text-[20px] leading-none" style={{ color }}>
        <AnimatedNumber value={value} />
      </div>
      <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-500">{label}</div>
    </motion.div>
  );
}

function dayDate(startDate: string | null, day: number): string | null {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const d = new Date(`${startDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + day - 1);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

type SaveState = "idle" | "saving" | "saved" | "error";

export function ChecklistPanel(props: {
  slug: string | null;
  days: number;
  startDate: string | null;
  itinerary: ItineraryDay[];
  places: Place[];
  restaurants: string[][];
  neighborhoods: Neighborhood[];
  planning: TripPlanningState | undefined;
  canEdit: boolean;
  onPlanningChange: (p: TripPlanningState) => void;
  onFocusDay: (day: number) => void;
}) {
  const { slug, itinerary, planning, onPlanningChange, onFocusDay } = props;
  const editable = props.canEdit && !!slug;

  const health = tripHealth({
    days: props.days,
    startDate: props.startDate,
    itinerary,
    places: props.places,
    restaurants: props.restaurants,
    neighborhoods: props.neighborhoods,
    planning,
  });
  const activities = useMemo(() => listActivities(itinerary, planning), [itinerary, planning]);
  const counts = useMemo(() => filterCounts(activities), [activities]);
  const [filter, setFilter] = useState<ChecklistFilter>("all");
  const [picker, setPicker] = useState<string | null>(null);

  // ---- optimistic save, debounced and serialised ----
  const [save, setSave] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const lastSaved = useRef<TripPlanningState>(ensurePlanning(planning));
  const pending = useRef<TripPlanningState | null>(null);
  const inflight = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef({ slug, onPlanningChange });

  useEffect(() => {
    live.current = { slug, onPlanningChange };
  });

  // External changes (e.g. a refine) become the new baseline when nothing is unsaved.
  useEffect(() => {
    if (!pending.current && inflight.current === 0) lastSaved.current = ensurePlanning(planning);
  }, [planning]);

  const flush = async () => {
    const next = pending.current;
    const s = live.current.slug;
    if (!next || !s) return;
    pending.current = null;
    inflight.current += 1;
    setSave("saving");
    try {
      await savePlanning(s, next);
      lastSaved.current = next;
      if (!pending.current) {
        setSave("saved");
        setError(null);
        if (savedTimer.current) clearTimeout(savedTimer.current);
        savedTimer.current = setTimeout(() => setSave((v) => (v === "saved" ? "idle" : v)), 1800);
      }
    } catch (e) {
      if (!pending.current) live.current.onPlanningChange(lastSaved.current);
      setSave("error");
      setError(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      inflight.current -= 1;
    }
  };

  const commit = (next: TripPlanningState) => {
    if (!editable) return;
    onPlanningChange(next);
    pending.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      queue.current = queue.current.then(flush);
    }, SAVE_DELAY);
  };

  // Flush anything unsaved when the panel goes away.
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (savedTimer.current) clearTimeout(savedTimer.current);
      const s = live.current.slug;
      if (pending.current && s) savePlanning(s, pending.current, { keepalive: true }).catch(() => {});
    },
    [],
  );

  const pickFilter = (f: ChecklistFilter) => {
    setFilter(f);
    setPicker(null);
  };

  const visible = activities.filter((a) => matchesFilter(a.status, filter));
  const r = health.readiness;
  const sev = SEVERITY[health.severity];

  return (
    <MotionConfig reducedMotion="user">
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        className="space-y-4"
        aria-label="Trip checklist"
      >
        {/* ---------- health header ---------- */}
        <motion.div
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } } }}
          className="relative overflow-hidden rounded-card border border-ink-900/8 bg-white/70 p-4"
        >
          <motion.div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full blur-3xl"
            animate={{ backgroundColor: sev.wash }}
            transition={soft}
          />
          <div className="relative flex items-center gap-4">
            <ScoreRing score={health.score} severity={health.severity} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-300">Plan health</p>
                <SaveIndicator state={save} />
              </div>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.h3
                  key={health.severity}
                  initial={{ opacity: 0, y: 12, filter: "blur(3px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -12, filter: "blur(3px)" }}
                  transition={spring}
                  className="font-serif text-[24px] leading-tight"
                  style={{ color: sev.color }}
                >
                  {sev.label}
                </motion.h3>
              </AnimatePresence>
              <p className="mt-0.5 text-[12.5px] text-ink-500">
                <span className="font-semibold text-ink-700">
                  <AnimatedNumber value={r.confirmed} />
                </span>{" "}
                of <AnimatedNumber value={r.total - r.skipped} /> plans confirmed
              </p>
              <div className="mt-2">
                <StatusBar activities={activities} />
              </div>
            </div>
          </div>
          <div className="relative mt-4 grid grid-cols-4 gap-1.5">
            <Metric label="Confirmed" value={r.confirmed} color={STATUS_TONE.booked.fg} />
            <Metric label="To book" value={r.needsBooking} color={STATUS_TONE.needs_booking.fg} />
            <Metric label="Maybe" value={r.maybe} color={STATUS_TONE.maybe.fg} />
            <Metric label="Ideas" value={r.ideas} color={STATUS_TONE.idea.fg} />
          </div>

          <AnimatePresence>
            {error && save === "error" && (
              <motion.p
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                role="alert"
                className="relative mt-3 overflow-hidden text-[12px] text-rose-500"
              >
                {error} — your last change was undone.
              </motion.p>
            )}
          </AnimatePresence>

          {/* ---------- checks ---------- */}
          <motion.ul layout className="relative mt-3 space-y-1.5">
            <AnimatePresence initial={false}>
              {health.checks.map((c) => (
                <CheckRow
                  key={c.id}
                  check={c}
                  editable={editable}
                  onShow={c.filter ? () => pickFilter(c.filter!) : undefined}
                  onDay={c.day ? () => onFocusDay(c.day!) : undefined}
                  onDismiss={() => commit(dismissCheck(planning, c.id))}
                />
              ))}
            </AnimatePresence>
            <AnimatePresence>
              {health.checks.length === 0 && (
                <motion.li
                  key="clear"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={spring}
                  className="flex items-center gap-2 rounded-xl bg-sage-500/8 px-3 py-2 text-[12.5px] text-sage-500"
                >
                  <motion.span initial={{ rotate: -90, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ ...spring, delay: 0.1 }} aria-hidden>
                    ✓
                  </motion.span>
                  Dates, coverage, bookings and map all look good.
                </motion.li>
              )}
            </AnimatePresence>
          </motion.ul>
          {health.hiddenCount > 0 && (
            <motion.p layout className="relative mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-300">
              <AnimatedNumber value={health.hiddenCount} /> hidden
              {editable && (
                <button type="button" onClick={() => commit(restoreChecks(planning))} className="text-amber-700 underline-offset-2 hover:underline">
                  Restore
                </button>
              )}
            </motion.p>
          )}
        </motion.div>

        {/* ---------- filters ---------- */}
        <LayoutGroup id="checklist-filters">
          <div role="tablist" aria-label="Filter activities" className="flex flex-wrap gap-1">
            {CHECKLIST_FILTERS.map((f) => {
              const active = f.value === filter;
              return (
                <motion.button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => pickFilter(f.value)}
                  className={`relative h-7 rounded-full px-3 text-[12px] font-medium transition-colors ${active ? "text-white" : "text-ink-500 hover:text-ink-900"}`}
                >
                  {active && <motion.span layoutId="checklist-filter-pill" transition={spring} className="absolute inset-0 rounded-full bg-ink-900" />}
                  <span className="relative inline-flex items-center gap-1.5">
                    {f.label}
                    <span className={`font-mono text-[10px] ${active ? "text-white/70" : "text-ink-300"}`}>
                      <AnimatedNumber value={counts[f.value]} />
                    </span>
                  </span>
                </motion.button>
              );
            })}
          </div>
        </LayoutGroup>

        {/* ---------- activities by day ---------- */}
        <LayoutGroup id="checklist-days">
          <motion.div layout className="space-y-3">
            <AnimatePresence initial={false} mode="popLayout">
              {itinerary.map((day) => {
                const items = visible.filter((a) => a.day === day.number);
                if (!items.length) return null;
                const all = activities.filter((a) => a.day === day.number && a.status !== "skip");
                const done = all.filter((a) => a.status === "booked" || a.status === "paid").length;
                const date = dayDate(props.startDate, day.number);
                return (
                  <motion.section
                    key={day.number}
                    layout
                    initial={{ opacity: 0, y: 20, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }}
                    transition={spring}
                    className="rounded-card border border-ink-900/8 bg-white/70 p-4"
                  >
                    <button type="button" onClick={() => onFocusDay(day.number)} className="group mb-2 flex w-full items-center gap-3 text-left">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-cream-100 font-mono text-[12px] text-ink-700 transition-colors group-hover:bg-amber-600 group-hover:text-white">
                        {day.number}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-serif text-[19px] leading-tight text-ink-900">{day.title || `Day ${day.number}`}</span>
                        {date && <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-300">{date}</span>}
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-300">
                        <span className="text-sage-500">
                          <AnimatedNumber value={done} />
                        </span>
                        /{all.length} set
                      </span>
                    </button>
                    <motion.ul layout className="divide-y divide-ink-900/6">
                      <AnimatePresence initial={false}>
                        {items.map((a) => (
                          <ActivityRow
                            key={a.id}
                            activity={a}
                            editable={editable}
                            pickerOpen={picker === a.id}
                            onTogglePicker={() => setPicker((p) => (p === a.id ? null : a.id))}
                            onStatus={(s) => {
                              setPicker(null);
                              if (s !== a.status) commit(setStatus(planning, a.id, s));
                            }}
                            onNote={(n) => commit(setNote(planning, a.id, n))}
                          />
                        ))}
                      </AnimatePresence>
                    </motion.ul>
                  </motion.section>
                );
              })}
            </AnimatePresence>
            <AnimatePresence>
              {visible.length === 0 && (
                <motion.p
                  key="empty"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-card border border-dashed border-ink-900/10 p-6 text-center text-[13px] text-ink-500"
                >
                  {activities.length === 0 ? "The itinerary is still empty." : "Nothing here — every item is accounted for."}
                </motion.p>
              )}
            </AnimatePresence>
          </motion.div>
        </LayoutGroup>
      </motion.section>
    </MotionConfig>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {state !== "idle" && state !== "error" && (
        <motion.span
          key={state}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          aria-live="polite"
          className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-300"
        >
          {state === "saving" ? (
            <motion.span
              aria-hidden
              className="size-1.5 rounded-full bg-amber-600"
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ duration: 0.9, repeat: Infinity }}
            />
          ) : (
            <span aria-hidden className="text-sage-500">✓</span>
          )}
          {state === "saving" ? "Saving" : "Saved"}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function CheckRow({
  check,
  editable,
  onShow,
  onDay,
  onDismiss,
}: {
  check: HealthCheck;
  editable: boolean;
  onShow?: () => void;
  onDay?: () => void;
  onDismiss: () => void;
}) {
  const risk = check.severity === "risk";
  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 80, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0, transition: { duration: 0.28 } }}
      transition={spring}
      className={`flex items-start gap-2.5 overflow-hidden rounded-xl border px-3 py-2 ${risk ? "border-rose-500/20 bg-rose-500/5" : "border-amber-600/15 bg-amber-500/5"}`}
    >
      <span aria-hidden className={`mt-1.5 size-1.5 shrink-0 rounded-full ${risk ? "bg-rose-500" : "bg-amber-600"}`} />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-ink-900">{check.title}</p>
        <p className="text-[12px] leading-snug text-ink-500">{check.detail}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {onShow && <MiniButton onClick={onShow}>Show</MiniButton>}
        {onDay && <MiniButton onClick={onDay}>Go to day</MiniButton>}
        {editable && (
          <MiniButton onClick={onDismiss} label={`Hide “${check.title}”`}>
            Hide
          </MiniButton>
        )}
      </div>
    </motion.li>
  );
}

function MiniButton({ onClick, children, label }: { onClick: () => void; children: React.ReactNode; label?: string }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      className="h-6 rounded-full border border-ink-900/10 bg-white/80 px-2.5 text-[11px] font-medium text-ink-500 hover:text-ink-900"
    >
      {children}
    </motion.button>
  );
}

function ActivityRow({
  activity: a,
  editable,
  pickerOpen,
  onTogglePicker,
  onStatus,
  onNote,
}: {
  activity: PlanningActivity;
  editable: boolean;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  onStatus: (s: PlanningStatusValue) => void;
  onNote: (n: string) => void;
}) {
  const [editingNote, setEditingNote] = useState(false);
  const [draft, setDraft] = useState(a.note ?? "");
  const skipped = a.status === "skip";

  const openNote = () => {
    setDraft(a.note ?? "");
    setEditingNote(true);
  };
  const closeNote = () => {
    setEditingNote(false);
    if (draft.trim() !== (a.note ?? "").trim()) onNote(draft);
  };

  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40, height: 0, transition: { duration: 0.22 } }}
      transition={spring}
      className="overflow-hidden py-2.5"
      onKeyDown={(e) => {
        if (e.key === "Escape" && pickerOpen) onTogglePicker();
      }}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-amber-700">{a.time}</p>
          <motion.p
            animate={{ opacity: skipped ? 0.5 : 1 }}
            className={`text-[13.5px] leading-[1.45] text-ink-700 ${skipped ? "line-through decoration-ink-300" : ""}`}
          >
            {a.text}
          </motion.p>
        </div>
        <StatusChip status={a.status} open={pickerOpen} onClick={editable ? onTogglePicker : undefined} />
      </div>

      <AnimatePresence initial={false}>
        {pickerOpen && editable && (
          <motion.div
            key="picker"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={spring}
            className="overflow-hidden"
          >
            <LayoutGroup id={`pick-${a.id}`}>
              <motion.div
                role="listbox"
                aria-label="Set status"
                className="mt-2 flex flex-wrap gap-1"
                initial="hidden"
                animate="show"
                variants={{ show: { transition: { staggerChildren: 0.03 } } }}
              >
                {PLANNING_STATUSES.map((s) => {
                  const tone = STATUS_TONE[s];
                  const active = s === a.status;
                  return (
                    <motion.button
                      key={s}
                      type="button"
                      role="option"
                      aria-selected={active}
                      variants={{ hidden: { opacity: 0, scale: 0.7, y: -4 }, show: { opacity: 1, scale: 1, y: 0 } }}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => onStatus(s)}
                      className="relative h-7 rounded-full px-2.5 text-[11.5px] font-semibold"
                      style={{ color: active ? tone.fg : "#6b5f51" }}
                    >
                      {active && (
                        <motion.span layoutId="active-status" transition={spring} className="absolute inset-0 rounded-full" style={{ backgroundColor: tone.bg }} />
                      )}
                      <span className="relative inline-flex items-center gap-1">
                        <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: tone.dot }} />
                        {STATUS_LABEL[s]}
                      </span>
                    </motion.button>
                  );
                })}
              </motion.div>
            </LayoutGroup>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false} mode="popLayout">
        {editingNote ? (
          <motion.div key="edit" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <textarea
              autoFocus
              value={draft}
              maxLength={NOTE_MAX}
              rows={2}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={closeNote}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
                  e.preventDefault();
                  closeNote();
                }
                if (e.key === "Escape") {
                  setDraft(a.note ?? "");
                  setEditingNote(false);
                }
              }}
              placeholder="Confirmation number, time, who's booking…"
              className="mt-2 w-full resize-none rounded-xl border border-ink-900/10 bg-cream-50 px-3 py-2 text-[12.5px] text-ink-900 outline-none placeholder:text-ink-300 focus:border-amber-600/50"
            />
            <p className="text-right font-mono text-[9.5px] text-ink-300">
              {draft.length}/{NOTE_MAX}
            </p>
          </motion.div>
        ) : a.note ? (
          <motion.button
            key="note"
            type="button"
            disabled={!editable}
            onClick={openNote}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-1.5 block w-full rounded-lg border-l-2 border-amber-600/40 bg-cream-50/70 px-2.5 py-1 text-left text-[12px] italic text-ink-500 enabled:hover:bg-cream-100 disabled:cursor-default"
          >
            {a.note}
          </motion.button>
        ) : editable ? (
          <motion.button
            key="add"
            type="button"
            onClick={openNote}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-300 hover:text-amber-700"
          >
            + Note
          </motion.button>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}
