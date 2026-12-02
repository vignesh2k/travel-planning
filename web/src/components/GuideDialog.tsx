"use client";

import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { downloadBlob, pdfBlob, streamGuide } from "@/lib/guide-api";
import {
  defaultGuideSections,
  GUIDE_SECTION_META,
  GUIDE_STYLES,
  type GuideSectionKey,
  type GuideSections,
  type GuideStageStatus,
  type GuideStyle,
  sectionSummary,
  visibleGuideSections,
} from "@/lib/guide-options";

import { AnimatedNumber } from "./AnimatedNumber";

const spring = { type: "spring" as const, stiffness: 380, damping: 32 };
const bouncy = { type: "spring" as const, stiffness: 520, damping: 22 };

/** Deterministic pseudo-random in [0, 1) so renders stay pure. */
const rand = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

interface Stage {
  key: string;
  label: string;
  status: GuideStageStatus;
  detail?: string;
}

type Phase = "setup" | "building" | "done" | "error";

export function GuideDialog(props: { slug: string; destination: string; open: boolean; onClose: () => void; isOwner: boolean }) {
  return <AnimatePresence>{props.open && <GuideDialogBody key="guide" {...props} />}</AnimatePresence>;
}

function GuideDialogBody({ slug, destination, onClose, isOwner }: { slug: string; destination: string; onClose: () => void; isOwner: boolean }) {
  const reduce = useReducedMotion();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const ctrl = useRef<AbortController | null>(null);
  const [sections, setSections] = useState<GuideSections>(() => defaultGuideSections(isOwner));
  const [style, setStyle] = useState<GuideStyle>("editorial");
  const [phase, setPhase] = useState<Phase>("setup");
  const [stages, setStages] = useState<Stage[]>([]);
  const [error, setError] = useState("");
  const [file, setFile] = useState<{ url: string; blob: Blob; name: string } | null>(null);
  const [elapsed, setElapsed] = useState(0);

  // Focus management: remember the opener, focus the panel, restore on close. Lock page scroll.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      ctrl.current?.abort();
      opener?.focus?.();
    };
  }, []);

  useEffect(() => () => {
    if (file) URL.revokeObjectURL(file.url);
  }, [file]);

  useEffect(() => {
    if (phase !== "building") return;
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [phase]);

  // Esc closes from anywhere (focus can briefly land on <body> while footers swap).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // When the phase swaps the footer, move focus to the new primary action once it has animated in.
  useEffect(() => {
    const id = setTimeout(() => {
      if (panel.current && !panel.current.contains(document.activeElement)) {
        (panel.current.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current).focus();
      }
    }, 320);
    return () => clearTimeout(id);
  }, [phase]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !panel.current) return;
    const focusables = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')];
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const build = async () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setPhase("building");
    setStages([]);
    setError("");
    setElapsed(0);
    try {
      for await (const ev of streamGuide(slug, { sections, style }, c.signal)) {
        if (ev.type === "stage") {
          setStages((list) => {
            const i = list.findIndex((s) => s.key === ev.key);
            const next: Stage = { key: ev.key, label: ev.label, status: ev.status, detail: ev.detail };
            if (i < 0) return [...list, next];
            const copy = list.slice();
            copy[i] = next;
            return copy;
          });
        } else if (ev.type === "done") {
          const blob = pdfBlob(ev.pdf_base64);
          setFile({ url: URL.createObjectURL(blob), blob, name: ev.filename });
          downloadBlob(blob, ev.filename);
          setPhase("done");
          return;
        } else {
          throw new Error(ev.message);
        }
      }
      throw new Error("The connection closed before the guide was ready.");
    } catch (e) {
      if (c.signal.aborted) return;
      setError(e instanceof Error ? e.message : "Couldn't build the guide.");
      setPhase("error");
    }
  };

  const days = stages.filter((s) => s.key.startsWith("day_"));
  const daysDone = days.filter((s) => s.status === "done" || s.status === "error").length;
  const compile = stages.find((s) => s.key === "compile");
  const settled = stages.filter((s) => s.status === "done" || s.status === "error").length;
  const progress = stages.length ? settled / stages.length : 0;

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
    >
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-ink-900/40 backdrop-blur-[3px]"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        initial={reduce ? { opacity: 0 } : { y: 80, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { y: 60, opacity: 0, scale: 0.98, transition: { duration: 0.22 } }}
        transition={{ type: "spring", stiffness: 340, damping: 30 }}
        className="relative flex h-[100dvh] w-full outline-none flex-col overflow-hidden bg-cream-50 shadow-[0_30px_80px_-30px_rgba(31,26,20,0.55)] sm:h-auto sm:max-h-[min(760px,92dvh)] sm:max-w-[560px] sm:rounded-[22px] sm:border sm:border-ink-900/10"
      >
        <div className="h-1.5 w-full shrink-0 bg-amber-600/90" />
        <header className="flex shrink-0 items-start justify-between gap-4 px-5 pb-3 pt-5 sm:px-7">
          <div className="min-w-0">
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: 0.05 }}
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-600"
            >
              Print guide
            </motion.p>
            <motion.h2
              id={titleId}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: 0.1 }}
              className="mt-1 truncate font-serif text-[28px] leading-tight text-ink-900"
            >
              {destination}
            </motion.h2>
          </div>
          <motion.button
            type="button"
            onClick={onClose}
            aria-label="Close"
            whileHover={{ rotate: 90, scale: 1.08 }}
            whileTap={{ scale: 0.9 }}
            transition={bouncy}
            className="mt-1 grid size-9 shrink-0 place-items-center rounded-full bg-cream-100 text-ink-500 hover:text-ink-900"
          >
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </motion.button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 sm:px-7">
          <AnimatePresence mode="wait" initial={false}>
            {phase === "setup" && (
              <motion.div key="setup" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40, filter: "blur(4px)" }} transition={spring}>
                <Setup isOwner={isOwner} sections={sections} setSections={setSections} style={style} setStyle={setStyle} />
              </motion.div>
            )}
            {(phase === "building" || phase === "done") && (
              <motion.div key="build" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={spring}>
                <PageStack
                  total={days.length}
                  done={daysDone}
                  compiling={compile?.status === "running"}
                  finished={phase === "done"}
                  reduce={!!reduce}
                />
                <div className="mb-3 mt-1 flex items-baseline justify-between">
                  <p className="font-serif text-[20px] text-ink-900" aria-live="polite">
                    {phase === "done" ? (
                      "Your guide is ready"
                    ) : compile?.status === "running" ? (
                      "Typesetting…"
                    ) : (
                      <>
                        <AnimatedNumber value={daysDone} /> of {days.length || "…"} days written
                      </>
                    )}
                  </p>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-300">{elapsed}s</span>
                </div>
                <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-cream-200">
                  <motion.div
                    className="h-full rounded-full bg-amber-600"
                    initial={{ width: "2%" }}
                    animate={{ width: `${Math.max(2, (phase === "done" ? 1 : progress) * 100)}%` }}
                    transition={{ type: "spring", stiffness: 120, damping: 20 }}
                  />
                </div>
                <motion.ul layout className="space-y-1.5" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.05 } } }}>
                  {stages.map((s) => (
                    <StageRow key={s.key} stage={s} />
                  ))}
                </motion.ul>
              </motion.div>
            )}
            {phase === "error" && (
              <motion.div
                key="error"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1, x: reduce ? 0 : [0, -8, 8, -5, 5, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45 }}
                className="rounded-card border border-rose-500/25 bg-rose-500/6 p-4"
              >
                <p className="font-serif text-[20px] text-ink-900">That didn&apos;t print</p>
                <p className="mt-1 text-[13.5px] text-ink-500">{error}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <footer className="shrink-0 border-t border-ink-900/8 bg-cream-50/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-7">
          <AnimatePresence mode="wait" initial={false}>
            {phase === "setup" && (
              <motion.div key="f-setup" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex items-center gap-3">
                <p className="min-w-0 flex-1 text-[12px] leading-snug text-ink-500">{sectionSummary(sections, isOwner)}.</p>
                <PrimaryButton onClick={build} autoFocus>
                  Build guide
                </PrimaryButton>
              </motion.div>
            )}
            {phase === "building" && (
              <motion.div key="f-build" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex items-center gap-3">
                <p className="min-w-0 flex-1 text-[12px] text-ink-500">Writing each day in parallel. Usually under a minute.</p>
                <motion.button
                  type="button"
                  data-autofocus
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    ctrl.current?.abort();
                    setPhase("setup");
                  }}
                  className="h-10 rounded-btn px-4 text-[13px] font-semibold text-ink-500 hover:bg-cream-100 hover:text-ink-900"
                >
                  Cancel
                </motion.button>
              </motion.div>
            )}
            {phase === "done" && file && (
              <motion.div key="f-done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex flex-wrap items-center gap-2">
                <a
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-10 rounded-btn px-3 text-[13px] font-semibold leading-10 text-ink-500 hover:bg-cream-100 hover:text-ink-900"
                >
                  Open preview
                </a>
                <button type="button" onClick={() => setPhase("setup")} className="h-10 rounded-btn px-3 text-[13px] font-semibold text-ink-500 hover:bg-cream-100 hover:text-ink-900">
                  Change options
                </button>
                <span className="flex-1" />
                <PrimaryButton onClick={() => downloadBlob(file.blob, file.name)} autoFocus>
                  Download again
                </PrimaryButton>
              </motion.div>
            )}
            {phase === "error" && (
              <motion.div key="f-err" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => setPhase("setup")} className="h-10 rounded-btn px-3 text-[13px] font-semibold text-ink-500 hover:bg-cream-100">
                  Back
                </button>
                <PrimaryButton onClick={build} autoFocus>
                  Try again
                </PrimaryButton>
              </motion.div>
            )}
          </AnimatePresence>
        </footer>
      </motion.div>
    </motion.div>
  );
}

function PrimaryButton({ children, onClick, autoFocus }: { children: string; onClick: () => void; autoFocus?: boolean }) {
  return (
    <motion.button
      type="button"
      data-autofocus={autoFocus || undefined}
      onClick={onClick}
      whileHover={{ y: -2, boxShadow: "0 10px 24px -10px rgba(201,100,66,0.7)" }}
      whileTap={{ scale: 0.95, y: 0 }}
      transition={bouncy}
      className="h-10 shrink-0 rounded-btn bg-amber-600 px-5 text-[13.5px] font-semibold text-white hover:bg-amber-700"
    >
      {children}
    </motion.button>
  );
}

/* ───────────────────────── setup ───────────────────────── */

function Setup({
  isOwner,
  sections,
  setSections,
  style,
  setStyle,
}: {
  isOwner: boolean;
  sections: GuideSections;
  setSections: (fn: (s: GuideSections) => GuideSections) => void;
  style: GuideStyle;
  setStyle: (s: GuideStyle) => void;
}) {
  const keys = visibleGuideSections(isOwner);
  const onRadioKey = (e: ReactKeyboardEvent, i: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = GUIDE_STYLES[(i + delta + GUIDE_STYLES.length) % GUIDE_STYLES.length];
    setStyle(next.key);
    (e.currentTarget.parentElement?.children[(i + delta + GUIDE_STYLES.length) % GUIDE_STYLES.length] as HTMLElement | undefined)?.focus();
  };
  return (
    <div>
      <p className="text-[13.5px] leading-relaxed text-ink-500">
        A deeper, printable version of your trip: a timed schedule for every day, plus whatever you switch on below.
      </p>

      <h3 className="mb-2 mt-5 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-300">Sections</h3>
      <motion.ul className="divide-y divide-ink-900/6 rounded-card border border-ink-900/8 bg-white/70" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.05 } } }}>
        <motion.li variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium text-ink-900">Timed schedule</p>
            <p className="text-[12px] text-ink-500">Always included, breakfast to last drinks</p>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-300">Always</span>
        </motion.li>
        {keys.map((k: GuideSectionKey) => (
          <motion.li key={k} variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }} className="px-4 py-3">
            <Toggle
              checked={sections[k]}
              onChange={() => setSections((s) => ({ ...s, [k]: !s[k] }))}
              label={GUIDE_SECTION_META[k].label}
              blurb={GUIDE_SECTION_META[k].blurb}
            />
          </motion.li>
        ))}
      </motion.ul>

      <h3 className="mb-2 mt-5 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-300">Style</h3>
      <LayoutGroup id="guide-style">
        <div role="radiogroup" aria-label="PDF style" className="grid grid-cols-3 gap-2">
          {GUIDE_STYLES.map((s, i) => {
            const on = style === s.key;
            return (
              <motion.button
                key={s.key}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                onClick={() => setStyle(s.key)}
                onKeyDown={(e) => onRadioKey(e, i)}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.96 }}
                transition={bouncy}
                className="relative rounded-card p-2 text-left"
              >
                {on && <motion.span layoutId="style-ring" transition={bouncy} className="absolute inset-0 rounded-card border-2 border-amber-600 bg-amber-600/6" />}
                <span className="relative block">
                  <MiniPage styleKey={s.key} active={on} />
                  <span className={`mt-2 block text-[12.5px] font-semibold ${on ? "text-ink-900" : "text-ink-700"}`}>{s.label}</span>
                  <span className="block text-[11px] leading-snug text-ink-500">{s.blurb}</span>
                </span>
              </motion.button>
            );
          })}
        </div>
      </LayoutGroup>
    </div>
  );
}

function Toggle({ checked, onChange, label, blurb }: { checked: boolean; onChange: () => void; label: string; blurb: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={onChange} className="flex w-full items-center gap-3 text-left">
      <span className="min-w-0 flex-1">
        <span className={`block text-[13.5px] font-medium transition-colors ${checked ? "text-ink-900" : "text-ink-500"}`}>{label}</span>
        <span className="block text-[12px] text-ink-500">{blurb}</span>
      </span>
      <motion.span
        className={`flex h-6 w-11 shrink-0 rounded-full p-0.5 ${checked ? "justify-end" : "justify-start"}`}
        animate={{ backgroundColor: checked ? "#c96442" : "#e8dcc4" }}
        transition={{ duration: 0.2 }}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 700, damping: 28 }}
          whileTap={{ width: 26 }}
          className="block h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(31,26,20,0.25)]"
        />
      </motion.span>
    </button>
  );
}

/** A tiny live sketch of each layout, so the choice is visual. */
function MiniPage({ styleKey, active }: { styleKey: GuideStyle; active: boolean }) {
  const paper = styleKey === "classic" ? "bg-white" : "bg-cream-100";
  return (
    <motion.span
      animate={{ rotate: active ? -2 : 0, scale: active ? 1.03 : 1 }}
      transition={bouncy}
      className={`relative block aspect-[3/4] overflow-hidden rounded-[6px] border border-ink-900/10 ${paper} p-2 shadow-[0_6px_16px_-10px_rgba(31,26,20,0.5)]`}
    >
      {styleKey === "editorial" && (
        <>
          <span className="absolute inset-x-0 top-0 h-1 bg-amber-600" />
          <span className="mt-3 block font-serif text-[15px] leading-none text-amber-600">01</span>
          <span className="mt-1 block h-1.5 w-4/5 rounded-full bg-ink-900/70" />
          <span className="mt-2 block h-1 w-full rounded-full bg-ink-900/15" />
          <span className="mt-1 block h-1 w-5/6 rounded-full bg-ink-900/15" />
          <span className="mt-2 grid grid-cols-2 gap-1">
            <span className="h-4 rounded-sm bg-white/80" />
            <span className="h-4 rounded-sm bg-white/80" />
          </span>
        </>
      )}
      {styleKey === "compact" && (
        <>
          <span className="block h-1.5 w-3/5 rounded-full bg-ink-900/70" />
          <span className="mt-1 block h-px w-full bg-amber-600" />
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className="mt-1 flex gap-1">
              <span className="h-0.5 w-1.5 rounded-full bg-amber-600/70" />
              <span className="h-0.5 flex-1 rounded-full bg-ink-900/20" style={{ marginRight: `${(i * 7) % 20}%` }} />
            </span>
          ))}
        </>
      )}
      {styleKey === "classic" && (
        <>
          <span className="mt-2 block font-serif text-[13px] leading-none text-amber-600">01</span>
          <span className="mt-1 block h-1.5 w-3/4 rounded-full bg-ink-900/80" />
          <span className="mt-2 block h-px w-full bg-ink-900/70" />
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className="block border-b border-ink-900/10 py-[3px]">
              <span className="block h-0.5 rounded-full bg-ink-900/25" style={{ width: `${85 - i * 9}%` }} />
            </span>
          ))}
        </>
      )}
    </motion.span>
  );
}

/* ───────────────────────── progress ───────────────────────── */

function StageRow({ stage }: { stage: Stage }) {
  const { status } = stage;
  return (
    <motion.li
      layout
      variants={{ hidden: { opacity: 0, y: 10, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1 } }}
      transition={spring}
      className={`flex items-center gap-3 rounded-xl border px-3 py-2 transition-colors duration-300 ${
        status === "running"
          ? "border-amber-600/30 bg-white"
          : status === "done"
            ? "border-ink-900/6 bg-white/70"
            : status === "error"
              ? "border-amber-600/20 bg-amber-500/6"
              : "border-dashed border-ink-900/10 bg-transparent"
      }`}
    >
      <StatusIcon status={status} />
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[13px] ${status === "pending" ? "text-ink-300" : "font-medium text-ink-900"}`}>{stage.label}</p>
        <AnimatePresence mode="wait" initial={false}>
          {stage.detail ? (
            <motion.p
              key={stage.detail}
              initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0 }}
              transition={spring}
              className={`truncate font-serif text-[14px] ${status === "error" ? "text-amber-700" : "text-ink-500"}`}
            >
              {stage.detail}
            </motion.p>
          ) : status === "running" ? (
            <motion.div key="shimmer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="atlas-shimmer mt-1 h-2.5 w-2/5 rounded" />
          ) : null}
        </AnimatePresence>
      </div>
      <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink-300">
        {status === "pending" ? "queued" : status === "running" ? "writing" : status === "error" ? "fallback" : "done"}
      </span>
    </motion.li>
  );
}

function StatusIcon({ status }: { status: GuideStageStatus }) {
  return (
    <span className="relative grid size-6 shrink-0 place-items-center">
      <AnimatePresence mode="popLayout" initial={false}>
        {status === "pending" && (
          <motion.span key="p" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="size-2 rounded-full border border-ink-300" />
        )}
        {status === "running" && (
          <motion.span
            key="r"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: 360 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ rotate: { repeat: Infinity, duration: 0.9, ease: "linear" }, default: spring }}
            className="size-5 rounded-full border-2 border-amber-600/25 border-t-amber-600"
          />
        )}
        {status === "done" && (
          <motion.span key="d" initial={{ scale: 0 }} animate={{ scale: [0, 1.25, 1] }} transition={{ duration: 0.4 }} className="grid size-6 place-items-center rounded-full bg-sage-500 text-white">
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
              <motion.path
                d="M3.5 8.5l3 3 6-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.35, delay: 0.1 }}
              />
            </svg>
          </motion.span>
        )}
        {status === "error" && (
          <motion.span key="e" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={bouncy} className="grid size-6 place-items-center rounded-full bg-amber-600 text-[12px] font-bold text-white">
            !
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/** Pages land on a stack as days finish, riffle while typesetting, and burst into confetti at the end. */
function PageStack({ total, done, compiling, finished, reduce }: { total: number; done: number; compiling: boolean; finished: boolean; reduce: boolean }) {
  const shown = Math.min(done, 8);
  return (
    <div className="relative mx-auto mb-2 mt-1 h-40 w-full" aria-hidden>
      <motion.div
        className="absolute left-1/2 top-3 h-32 w-24 -translate-x-1/2"
        animate={finished && !reduce ? { y: [0, -14, 0], scale: [1, 1.06, 1] } : compiling && !reduce ? { rotate: [0, -1.5, 1.5, 0] } : {}}
        transition={finished ? { duration: 0.6, ease: "easeOut" } : { duration: 0.7, repeat: Infinity }}
      >
        {/* Ghost slot so the stack has a home before the first page lands. */}
        <div className="absolute inset-0 rounded-[8px] border border-dashed border-ink-900/15" />
        <AnimatePresence>
          {Array.from({ length: shown }, (_, i) => {
            const tilt = (rand(i + 1) - 0.5) * 10;
            return (
              <motion.div
                key={i}
                initial={reduce ? { opacity: 0 } : { y: -120, x: (rand(i + 7) - 0.5) * 160, rotate: tilt * 4, opacity: 0, scale: 0.8 }}
                animate={{
                  y: -i * 2.5,
                  x: compiling && !reduce ? [(i - shown / 2) * 1.5, (i - shown / 2) * 6, (i - shown / 2) * 1.5] : 0,
                  rotate: tilt,
                  opacity: 1,
                  scale: 1,
                }}
                transition={
                  compiling ? { x: { duration: 0.8, repeat: Infinity, delay: i * 0.06 }, default: bouncy } : { type: "spring", stiffness: 260, damping: 18 }
                }
                className="absolute inset-0 rounded-[8px] border border-ink-900/10 bg-white p-2.5 shadow-[0_10px_24px_-14px_rgba(31,26,20,0.5)]"
                style={{ zIndex: i }}
              >
                <span className="block font-serif text-[18px] leading-none text-amber-600">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-1.5 block h-1.5 w-4/5 rounded-full bg-ink-900/60" />
                {[90, 75, 85, 60, 80].map((w, j) => (
                  <span key={j} className="mt-1.5 block h-1 rounded-full bg-ink-900/12" style={{ width: `${w}%` }} />
                ))}
              </motion.div>
            );
          })}
        </AnimatePresence>
        {finished && (
          <motion.div
            initial={{ scale: 0, rotate: -40 }}
            animate={{ scale: 1, rotate: -8 }}
            transition={{ ...bouncy, delay: 0.15 }}
            className="absolute -right-6 -top-3 z-20 rounded-full bg-amber-600 px-2.5 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-white shadow-lg"
          >
            {total} {total === 1 ? "day" : "days"}
          </motion.div>
        )}
      </motion.div>
      {finished && !reduce && <Confetti />}
    </div>
  );
}

function Confetti() {
  const colors = ["#c96442", "#e08566", "#3a8a5a", "#1f1a14", "#d6724f", "#efe6d3"];
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2">
      {Array.from({ length: 28 }, (_, i) => {
        const angle = rand(i) * Math.PI * 2;
        const dist = 70 + rand(i + 50) * 110;
        const w = 4 + rand(i + 9) * 5;
        return (
          <motion.span
            key={i}
            className="absolute block rounded-[1px]"
            style={{ width: w, height: w * (rand(i + 3) > 0.5 ? 2.2 : 1), backgroundColor: colors[i % colors.length] }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.4 }}
            animate={{
              x: Math.cos(angle) * dist,
              y: [0, Math.sin(angle) * dist - 30, Math.sin(angle) * dist + 60],
              opacity: [1, 1, 0],
              rotate: rand(i + 20) * 720 - 360,
              scale: 1,
            }}
            transition={{ duration: 1.3 + rand(i + 30) * 0.5, ease: [0.2, 0.7, 0.3, 1] }}
          />
        );
      })}
    </div>
  );
}
