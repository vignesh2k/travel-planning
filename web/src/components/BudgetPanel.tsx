"use client";

import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { generateBudget, getBudget, saveBudgetDay } from "@/lib/budget-api";
import {
  type BudgetView,
  EXTRAS_LABEL,
  categoryColor,
  categoryTotals,
  currencySymbol,
  dayBreakdown,
  dayTotal,
  formatGbp,
  formatMoney,
  toGbp,
  tripTotals,
} from "@/lib/budget-math";
import type { BudgetDay, BudgetItem, ItineraryDay } from "@/lib/types";

const spring = { type: "spring" as const, stiffness: 380, damping: 30 };
const soft = { type: "spring" as const, stiffness: 220, damping: 26 };
const SAVE_DEBOUNCE_MS = 700;
const LOADING_LINES = [
  "Pricing out coffee and pastries…",
  "Checking museum ticket prices…",
  "Counting tram fares…",
  "Tallying street food stops…",
  "Converting to pounds…",
];

type Load =
  | { slug: string; phase: "loading" }
  | { slug: string; phase: "ready"; budget: BudgetView | null }
  | { slug: string; phase: "error"; error: string };

type SaveState = "idle" | "saving" | "saved" | "error";

/** Counts smoothly to `value`, rendered through `format` (e.g. currency). */
function Money({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  const reduce = useReducedMotion();
  useEffect(() => {
    const c = animate(mv, value, reduce ? { duration: 0 } : { duration: 0.9, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [mv, value, reduce]);
  return <motion.span className={`tabular-nums ${className ?? ""}`}>{text}</motion.span>;
}

export function BudgetPanel({
  slug,
  destination,
  itinerary,
  canEdit,
}: {
  slug: string | null;
  destination: string;
  itinerary: ItineraryDay[];
  canEdit: boolean;
}) {
  const [load, setLoad] = useState<Load | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const genCtrl = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!slug) return;
    const c = new AbortController();
    getBudget(slug, c.signal)
      .then((budget) => setLoad({ slug, phase: "ready", budget }))
      .catch((e) => {
        if (!c.signal.aborted) setLoad({ slug, phase: "error", error: e instanceof Error ? e.message : "Couldn't load the budget" });
      });
    return () => c.abort();
  }, [slug, reloadKey]);

  useEffect(() => () => genCtrl.current?.abort(), []);

  // A stale load for a previous slug counts as loading.
  const current: Load | null = slug ? (load?.slug === slug ? load : { slug, phase: "loading" }) : null;
  const budget = current?.phase === "ready" ? current.budget : null;

  const setBudget = useCallback(
    (fn: (b: BudgetView) => BudgetView) =>
      setLoad((l) => (l && l.phase === "ready" && l.budget ? { ...l, budget: fn(l.budget) } : l)),
    [],
  );

  const generate = async () => {
    if (!slug || generating) return;
    genCtrl.current?.abort();
    const c = new AbortController();
    genCtrl.current = c;
    setGenerating(true);
    setGenError(null);
    try {
      const fresh = await generateBudget(slug, c.signal);
      setLoad({ slug, phase: "ready", budget: fresh });
    } catch (e) {
      if (!c.signal.aborted) setGenError(e instanceof Error ? e.message : "Couldn't estimate the budget");
    } finally {
      if (!c.signal.aborted) setGenerating(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
      className="rounded-card border border-ink-900/8 bg-white/70 p-4"
    >
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-[22px] leading-tight text-ink-900">Budget</h3>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-300">Per person · excl. flights &amp; stays</p>
        </div>
        {canEdit && budget && (
          <motion.button
            type="button"
            onClick={generate}
            disabled={generating}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.94 }}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-ink-900/10 bg-white px-3 text-[12px] font-semibold text-ink-700 shadow-sm hover:border-amber-600/40 hover:text-amber-700 disabled:opacity-60"
          >
            <motion.span
              aria-hidden
              animate={generating ? { rotate: 360 } : { rotate: 0 }}
              transition={generating ? { repeat: Infinity, duration: 0.9, ease: "linear" } : spring}
            >
              ↻
            </motion.span>
            {generating ? "Re-estimating…" : "Re-estimate"}
          </motion.button>
        )}
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {!slug ? (
          <Fade key="noslug">
            <p className="rounded-xl bg-cream-100/70 px-3 py-3 text-[13px] text-ink-500">The budget appears once your plan is finished.</p>
          </Fade>
        ) : current?.phase === "loading" ? (
          <Fade key="loading">
            <Skeleton rows={Math.max(2, Math.min(itinerary.length || 3, 6))} />
          </Fade>
        ) : current?.phase === "error" ? (
          <Fade key="error">
            <div className="rounded-xl bg-rose-500/8 px-3 py-3 text-[13px] text-rose-500">
              {current.error}{" "}
              <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-semibold underline underline-offset-2">
                Retry
              </button>
            </div>
          </Fade>
        ) : generating && !budget ? (
          <Fade key="generating">
            <Generating rows={Math.max(2, Math.min(itinerary.length || 3, 6))} />
          </Fade>
        ) : !budget ? (
          <Fade key="empty">
            <Empty canEdit={canEdit} destination={destination} onEstimate={generate} />
          </Fade>
        ) : (
          <Fade key="budget">
            <BudgetBody
              slug={slug}
              budget={budget}
              itinerary={itinerary}
              canEdit={canEdit}
              regenerating={generating}
              onRegenerate={generate}
              setBudget={setBudget}
            />
          </Fade>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {genError && (
          <motion.p
            initial={{ opacity: 0, y: -4, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto", x: [0, -6, 6, -3, 3, 0] }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.4 }}
            className="mt-3 overflow-hidden text-[12.5px] text-rose-500"
          >
            {genError}
          </motion.p>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

function Fade({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
      transition={{ duration: 0.25 }}
    >
      {children}
    </motion.div>
  );
}

function Skeleton({ rows }: { rows: number }) {
  return (
    <div>
      <div className="atlas-shimmer h-10 w-40 rounded-lg" />
      <div className="atlas-shimmer mt-2 h-3 w-24 rounded" />
      <div className="atlas-shimmer mt-4 h-2.5 w-full rounded-full" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="atlas-shimmer size-7 shrink-0 rounded-full" />
            <div className="flex-1">
              <div className="atlas-shimmer h-3 rounded" style={{ width: `${40 + ((i * 17) % 35)}%` }} />
              <div className="atlas-shimmer mt-2 h-2 rounded-full" style={{ width: `${55 + ((i * 23) % 40)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Generating({ rows }: { rows: number }) {
  const [line, setLine] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setLine((l) => (l + 1) % LOADING_LINES.length), 1800);
    return () => clearInterval(t);
  }, []);
  return (
    <div>
      <div className="mb-3 h-5 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={line}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={soft}
            className="text-[13px] text-amber-700"
          >
            {LOADING_LINES[line]}
          </motion.p>
        </AnimatePresence>
      </div>
      <Skeleton rows={rows} />
    </div>
  );
}

function Empty({ canEdit, destination, onEstimate }: { canEdit: boolean; destination: string; onEstimate: () => void }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-ink-900/10 bg-cream-50/60 px-4 py-6 text-center">
      <div className="relative mb-3 h-12 w-14" aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            initial={{ y: -30, opacity: 0 }}
            animate={reduce ? { y: 0, opacity: 1 } : { y: [-30, 0, -3, 0], opacity: 1 }}
            transition={{ delay: 0.15 + i * 0.18, duration: 0.7, ease: "easeOut" }}
            className="absolute left-1/2 h-3 w-10 -translate-x-1/2 rounded-full border border-amber-700/30 bg-amber-500/80 shadow-sm"
            style={{ bottom: i * 9 }}
          />
        ))}
      </div>
      <p className="font-serif text-[18px] text-ink-900">What will {destination || "this trip"} cost?</p>
      <p className="mt-1 max-w-[30ch] text-[12.5px] text-ink-500">
        {canEdit ? "A day-by-day estimate of food, activities and getting around, in local currency and pounds." : "The owner hasn't estimated a budget yet."}
      </p>
      {canEdit && (
        <motion.button
          type="button"
          onClick={onEstimate}
          whileHover={{ y: -2, scale: 1.03 }}
          whileTap={{ scale: 0.95 }}
          transition={spring}
          className="mt-4 h-9 rounded-full bg-amber-600 px-4 text-[13px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(201,100,66,0.8)] hover:bg-amber-700"
        >
          Estimate budget
        </motion.button>
      )}
    </div>
  );
}

function BudgetBody({
  slug,
  budget,
  itinerary,
  canEdit,
  regenerating,
  onRegenerate,
  setBudget,
}: {
  slug: string;
  budget: BudgetView;
  itinerary: ItineraryDay[];
  canEdit: boolean;
  regenerating: boolean;
  onRegenerate: () => void;
  setBudget: (fn: (b: BudgetView) => BudgetView) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<Record<number, SaveState>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const ctrls = useRef(new Map<number, AbortController>());

  useEffect(() => {
    const t = timers.current;
    const c = ctrls.current;
    return () => {
      t.forEach(clearTimeout);
      c.forEach((x) => x.abort());
    };
  }, []);

  const { currency, gbp_rate: rate, fx_ok: fxOk } = budget;
  const showGbp = fxOk && currency !== "GBP";
  const totals = useMemo(() => tripTotals(budget.days), [budget.days]);
  const cats = useMemo(() => categoryTotals(budget.days), [budget.days]);
  const titles = useMemo(() => new Map(itinerary.map((d) => [d.number, d.title])), [itinerary]);
  const fmt = useCallback((n: number) => formatMoney(n, currency), [currency]);
  const delta = totals.total - totals.estimated;
  const mismatch = itinerary.length > 0 && itinerary.length !== budget.days.length;

  const updateDay = (number: number, patch: Partial<Pick<BudgetDay, "override" | "items">>) => {
    const day = budget.days.find((d) => d.number === number);
    if (!day) return;
    const next = { ...day, ...patch };
    setBudget((b) => ({ ...b, days: b.days.map((d) => (d.number === number ? next : d)) }));
    setSaveState((s) => ({ ...s, [number]: "saving" }));
    setSaveError(null);
    const prev = timers.current.get(number);
    if (prev) clearTimeout(prev);
    timers.current.set(
      number,
      setTimeout(async () => {
        ctrls.current.get(number)?.abort();
        const c = new AbortController();
        ctrls.current.set(number, c);
        try {
          await saveBudgetDay(slug, number, { override: next.override, items: next.items }, c.signal);
          setSaveState((s) => ({ ...s, [number]: "saved" }));
        } catch (e) {
          if (c.signal.aborted) return;
          setSaveState((s) => ({ ...s, [number]: "error" }));
          setSaveError(e instanceof Error ? e.message : "Couldn't save");
        }
      }, SAVE_DEBOUNCE_MS),
    );
  };

  return (
    <div className={regenerating ? "pointer-events-none" : ""}>
      {/* Totals */}
      <div className="relative overflow-hidden rounded-xl bg-cream-50 px-4 py-3">
        {regenerating && <div className="atlas-shimmer absolute inset-0 opacity-60" aria-hidden />}
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-500">Trip total · {totals.days} {totals.days === 1 ? "day" : "days"}</p>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <Money value={totals.total} format={fmt} className="font-serif text-[36px] leading-tight text-ink-900" />
          {showGbp && <Money value={toGbp(totals.total, rate)} format={(n) => `≈ ${formatGbp(n)}`} className="text-[15px] font-medium text-ink-500" />}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-500">
          <span>
            <Money value={totals.perDay} format={fmt} className="font-medium text-ink-700" /> / day
            {showGbp && <Money value={toGbp(totals.perDay, rate)} format={(n) => ` (${formatGbp(n)})`} />}
          </span>
          <AnimatePresence>
            {Math.round(delta) !== 0 && (
              <motion.span
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={spring}
                className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] ${delta > 0 ? "bg-rose-500/10 text-rose-500" : "bg-sage-500/10 text-sage-500"}`}
              >
                {delta > 0 ? "+" : "−"}
                {fmt(Math.abs(delta))} vs estimate
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-300">
          {currency === "GBP"
            ? "Prices in pounds"
            : fxOk
              ? `1 ${currency} = ${rate < 0.01 ? rate.toPrecision(3) : rate.toFixed(4)} GBP · ${budget.gbp_rate_date}`
              : "Exchange rate unavailable"}
        </p>
      </div>

      {/* Category bar */}
      {cats.length > 0 && <CategoryBar cats={cats} total={cats.reduce((a, c) => a + c.amount, 0)} fmt={fmt} />}

      <AnimatePresence>
        {mismatch && canEdit && (
          <motion.button
            type="button"
            onClick={onRegenerate}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 block w-full overflow-hidden rounded-xl bg-amber-500/8 px-3 py-2 text-left text-[12.5px] text-amber-700 hover:bg-amber-500/12"
          >
            Your itinerary now has {itinerary.length} days — re-estimate to match ↻
          </motion.button>
        )}
      </AnimatePresence>

      {/* Days */}
      <LayoutGroup id="budget-days">
        <motion.ul layout className="mt-3 divide-y divide-ink-900/6" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }}>
          {budget.days.map((d, i) => (
            <DayRow
              key={d.number}
              index={i}
              day={d}
              title={titles.get(d.number) ?? d.title}
              currency={currency}
              rate={rate}
              showGbp={showGbp}
              maxDay={totals.maxDay}
              open={open === d.number}
              onToggle={() => setOpen((o) => (o === d.number ? null : d.number))}
              canEdit={canEdit}
              regenerating={regenerating}
              saveState={saveState[d.number] ?? "idle"}
              onChange={(patch) => updateDay(d.number, patch)}
            />
          ))}
        </motion.ul>
      </LayoutGroup>

      <AnimatePresence>
        {saveError && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0, x: [0, -5, 5, -2, 2, 0] }}
            exit={{ opacity: 0 }}
            className="mt-2 text-[12px] text-rose-500"
          >
            {saveError}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function CategoryBar({ cats, total, fmt }: { cats: { label: string; amount: number }[]; total: number; fmt: (n: number) => string }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="mt-3">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-cream-100">
        {cats.map((c, i) => (
          <motion.div
            key={c.label}
            layout
            initial={{ width: 0 }}
            animate={{ width: `${(c.amount / total) * 100}%`, opacity: hover && hover !== c.label ? 0.35 : 1 }}
            transition={reduce ? { duration: 0 } : { ...soft, delay: 0.15 + i * 0.08 }}
            onMouseEnter={() => setHover(c.label)}
            onMouseLeave={() => setHover(null)}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ backgroundColor: categoryColor(c.label) }}
          />
        ))}
      </div>
      <motion.ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.05, delayChildren: 0.3 } } }}>
        {cats.map((c) => (
          <motion.li
            key={c.label}
            variants={{ hidden: { opacity: 0, y: 4 }, show: { opacity: 1, y: 0 } }}
            onMouseEnter={() => setHover(c.label)}
            onMouseLeave={() => setHover(null)}
            className={`flex items-center gap-1.5 text-[11.5px] transition-opacity ${hover && hover !== c.label ? "opacity-40" : ""}`}
          >
            <span className="size-2 rounded-full" style={{ backgroundColor: categoryColor(c.label) }} aria-hidden />
            <span className="text-ink-700">{c.label}</span>
            <span className="tabular-nums text-ink-300">{fmt(c.amount)}</span>
          </motion.li>
        ))}
      </motion.ul>
    </div>
  );
}

function DayRow({
  index,
  day,
  title,
  currency,
  rate,
  showGbp,
  maxDay,
  open,
  onToggle,
  canEdit,
  regenerating,
  saveState,
  onChange,
}: {
  index: number;
  day: BudgetDay;
  title: string;
  currency: string;
  rate: number;
  showGbp: boolean;
  maxDay: number;
  open: boolean;
  onToggle: () => void;
  canEdit: boolean;
  regenerating: boolean;
  saveState: SaveState;
  onChange: (patch: Partial<Pick<BudgetDay, "override" | "items">>) => void;
}) {
  const reduce = useReducedMotion();
  const total = dayTotal(day);
  const lines = dayBreakdown(day);
  const edited = day.override != null || day.items.length > 0;
  const fmt = (n: number) => formatMoney(n, currency);
  const pct = maxDay > 0 ? (total / maxDay) * 100 : 0;

  return (
    <motion.li
      layout
      variants={{ hidden: { opacity: 0, x: -12 }, show: { opacity: 1, x: 0 } }}
      transition={spring}
      className={`-mx-2 rounded-xl px-2 transition-colors ${open ? "bg-amber-500/5" : "hover:bg-cream-100/60"}`}
    >
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 py-2.5 text-left">
        <motion.span
          animate={open ? { scale: [1, 1.2, 1], rotate: [0, -8, 0] } : { scale: 1 }}
          transition={{ duration: 0.4 }}
          className={`grid size-7 shrink-0 place-items-center rounded-full font-mono text-[11px] transition-colors ${open ? "bg-amber-600 text-white" : "bg-cream-100 text-ink-700"}`}
        >
          {day.number}
        </motion.span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[13.5px] font-medium text-ink-900">
              {title}
              <AnimatePresence>
                {edited && (
                  <motion.span
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    transition={spring}
                    className="ml-1.5 inline-block rounded-full bg-amber-500/12 px-1.5 py-px align-middle font-mono text-[9px] uppercase tracking-[0.12em] text-amber-700"
                  >
                    edited
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <span className="shrink-0 text-right">
              <Money value={total} format={fmt} className="text-[13.5px] font-semibold text-ink-900" />
              {showGbp && <Money value={toGbp(total, rate)} format={(n) => ` ${formatGbp(n)}`} className="ml-1 text-[11px] text-ink-300" />}
            </span>
          </div>
          {/* Day bar: grows to its share of the biggest day, segmented by category. */}
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-cream-100">
            <motion.div
              className={`flex h-full overflow-hidden rounded-full ${regenerating ? "atlas-shimmer" : ""}`}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={reduce ? { duration: 0 } : { ...soft, delay: 0.2 + index * 0.07 }}
            >
              {!regenerating &&
                lines.map((l) => (
                  <motion.span
                    key={l.label}
                    layout
                    className="h-full"
                    animate={{ flexGrow: Math.max(l.amount, 0) }}
                    transition={soft}
                    style={{ flexBasis: 0, backgroundColor: categoryColor(l.label) }}
                  />
                ))}
            </motion.div>
          </div>
        </div>
        <motion.span animate={{ rotate: open ? 90 : 0 }} transition={spring} className="shrink-0 text-[12px] text-ink-300" aria-hidden>
          ›
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="detail"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="overflow-hidden"
          >
            <DayDetail day={day} lines={lines} currency={currency} canEdit={canEdit} saveState={saveState} onChange={onChange} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function DayDetail({
  day,
  lines,
  currency,
  canEdit,
  saveState,
  onChange,
}: {
  day: BudgetDay;
  lines: { label: string; amount: number }[];
  currency: string;
  canEdit: boolean;
  saveState: SaveState;
  onChange: (patch: Partial<Pick<BudgetDay, "override" | "items">>) => void;
}) {
  const fmt = (n: number) => formatMoney(n, currency);
  const sym = currencySymbol(currency);
  const maxLine = lines.reduce((a, l) => Math.max(a, l.amount), 0);
  const [overrideText, setOverrideText] = useState(day.override != null ? String(day.override) : "");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");

  const commitOverride = (text: string) => {
    setOverrideText(text);
    const t = text.trim();
    if (!t) return onChange({ override: null });
    const n = Number(t);
    if (Number.isFinite(n) && n >= 0) onChange({ override: n });
  };

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!name.trim() || !Number.isFinite(n) || n < 0 || !amount.trim()) return;
    onChange({ items: [...day.items, { name: name.trim().slice(0, 80), amount: n }] });
    setName("");
    setAmount("");
  };

  const removeItem = (idx: number) => onChange({ items: day.items.filter((_: BudgetItem, i: number) => i !== idx) });

  return (
    <div className="space-y-3 pb-3 pl-10 pr-1">
      <motion.ul className="space-y-1.5" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }}>
        {lines.map((l) => (
          <motion.li key={l.label} layout variants={{ hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0 } }} className="text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-ink-700">
                <span className="size-2 rounded-full" style={{ backgroundColor: categoryColor(l.label) }} aria-hidden />
                {l.label}
              </span>
              <Money value={l.amount} format={fmt} className="text-ink-500" />
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-cream-100">
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundColor: categoryColor(l.label) }}
                initial={{ width: 0 }}
                animate={{ width: `${maxLine > 0 ? (l.amount / maxLine) * 100 : 0}%` }}
                transition={soft}
              />
            </div>
          </motion.li>
        ))}
      </motion.ul>

      {(canEdit || day.items.length > 0) && (
        <div className="rounded-xl border border-ink-900/8 bg-white/80 p-3">
          {canEdit && (
            <label className="flex items-center justify-between gap-3 text-[12.5px] text-ink-700">
              <span>
                Your estimate
                <span className="block font-mono text-[9.5px] uppercase tracking-[0.12em] text-ink-300">Replaces {fmt(day.estimated)}</span>
              </span>
              <span className="flex items-center gap-1">
                <motion.span
                  layout
                  className="flex h-8 items-center rounded-lg border border-ink-900/10 bg-cream-50 pl-2 focus-within:border-amber-600/60 focus-within:ring-2 focus-within:ring-amber-500/20"
                  whileFocus={{ scale: 1.03 }}
                >
                  <span className="text-[12px] text-ink-300">{sym}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={overrideText}
                    placeholder={String(day.estimated)}
                    onChange={(e) => commitOverride(e.target.value)}
                    className="w-24 bg-transparent px-1.5 text-right text-[13px] tabular-nums text-ink-900 outline-none placeholder:text-ink-300"
                    aria-label={`Your estimate for day ${day.number}`}
                  />
                </motion.span>
                <AnimatePresence>
                  {day.override != null && (
                    <motion.button
                      type="button"
                      initial={{ opacity: 0, scale: 0.5, width: 0 }}
                      animate={{ opacity: 1, scale: 1, width: "auto" }}
                      exit={{ opacity: 0, scale: 0.5, width: 0 }}
                      whileTap={{ scale: 0.9 }}
                      transition={spring}
                      onClick={() => commitOverride("")}
                      className="overflow-hidden whitespace-nowrap rounded-full px-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/10"
                    >
                      Reset
                    </motion.button>
                  )}
                </AnimatePresence>
              </span>
            </label>
          )}

          <div className={canEdit ? "mt-3 border-t border-ink-900/6 pt-3" : ""}>
            <p className="mb-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-500">{EXTRAS_LABEL}</p>
            <ul className="space-y-1">
              <AnimatePresence initial={false}>
                {day.items.map((it, i) => (
                  <motion.li
                    key={`${i}-${it.name}`}
                    layout
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 24, transition: { duration: 0.18 } }}
                    transition={spring}
                    className="group flex items-center justify-between gap-2 rounded-lg px-1 py-0.5 text-[12.5px] hover:bg-cream-100/70"
                  >
                    <span className="truncate text-ink-700">{it.name}</span>
                    <span className="flex items-center gap-1">
                      <span className="tabular-nums text-ink-500">{fmt(it.amount)}</span>
                      {canEdit && (
                        <motion.button
                          type="button"
                          whileHover={{ rotate: 90, scale: 1.15 }}
                          whileTap={{ scale: 0.8 }}
                          transition={spring}
                          onClick={() => removeItem(i)}
                          aria-label={`Remove ${it.name}`}
                          className="grid size-5 place-items-center rounded-full text-[12px] text-ink-300 hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          ×
                        </motion.button>
                      )}
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
              {!day.items.length && !canEdit && <li className="text-[12px] text-ink-300">None</li>}
            </ul>
            {canEdit && (
              <form onSubmit={addItem} className="mt-2 flex items-center gap-1.5">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Add an extra, e.g. cooking class"
                  maxLength={80}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-ink-900/10 bg-cream-50 px-2 text-[12.5px] text-ink-900 outline-none transition-shadow placeholder:text-ink-300 focus:border-amber-600/60 focus:ring-2 focus:ring-amber-500/20"
                  aria-label="Extra name"
                />
                <span className="flex h-8 w-24 items-center rounded-lg border border-ink-900/10 bg-cream-50 pl-2 focus-within:border-amber-600/60 focus-within:ring-2 focus-within:ring-amber-500/20">
                  <span className="text-[12px] text-ink-300">{sym}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className="w-full min-w-0 bg-transparent px-1.5 text-right text-[12.5px] tabular-nums text-ink-900 outline-none placeholder:text-ink-300"
                    aria-label="Extra amount"
                  />
                </span>
                <motion.button
                  type="submit"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.9 }}
                  transition={spring}
                  disabled={!name.trim() || !amount.trim()}
                  className="h-8 shrink-0 rounded-full bg-ink-900 px-3 text-[12px] font-semibold text-white disabled:opacity-40"
                >
                  Add
                </motion.button>
              </form>
            )}
          </div>

          {canEdit && <SaveBadge state={saveState} />}
        </div>
      )}
    </div>
  );
}

function SaveBadge({ state }: { state: SaveState }) {
  const label = state === "saving" ? "Saving…" : state === "saved" ? "Saved ✓" : state === "error" ? "Not saved" : "";
  return (
    <div className="mt-2 h-4 overflow-hidden text-right">
      <AnimatePresence mode="popLayout" initial={false}>
        {label && (
          <motion.span
            key={state}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={spring}
            className={`inline-block font-mono text-[9.5px] uppercase tracking-[0.14em] ${
              state === "error" ? "text-rose-500" : state === "saved" ? "text-sage-500" : "text-ink-300"
            }`}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
