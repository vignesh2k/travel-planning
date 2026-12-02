"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { streamAlternatives, swapRestaurant } from "@/lib/client-api";
import type { Alternative } from "@/lib/types";

import { ReviewLinks } from "./ReviewLinks";

const spring = { type: "spring" as const, stiffness: 380, damping: 32 };

// Desktop: actions slide in on hover/focus. Touch: always visible. Open rows keep them visible (see usage).
const HOVER_REVEAL =
  "lg:pointer-events-none lg:mt-0 lg:h-0 lg:translate-y-1 lg:overflow-hidden lg:opacity-0 lg:group-focus-within:pointer-events-auto lg:group-focus-within:mt-2 lg:group-focus-within:h-7 lg:group-focus-within:translate-y-0 lg:group-focus-within:opacity-100 lg:group-hover:pointer-events-auto lg:group-hover:mt-2 lg:group-hover:h-7 lg:group-hover:translate-y-0 lg:group-hover:opacity-100 [@media(pointer:coarse)]:!pointer-events-auto [@media(pointer:coarse)]:!mt-2 [@media(pointer:coarse)]:!h-7 [@media(pointer:coarse)]:!opacity-100";

interface AltState {
  for: string;
  items: Alternative[];
  phase: "loading" | "done" | "error";
  error?: string;
}

export function Restaurants({
  rows,
  destination,
  slug,
  canEdit,
  canExplore,
  onRowsChange,
  onGhosts,
  onToast,
}: {
  rows: string[][];
  destination: string;
  slug: string | null;
  canEdit: boolean;
  canExplore: boolean;
  onRowsChange: (rows: string[][]) => void;
  onGhosts: (alts: Alternative[]) => void;
  onToast: (text: string, tone: "ok" | "err") => void;
}) {
  const [alts, setAlts] = useState<AltState | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(() => onGhosts(alts?.items.filter((a) => a.lat != null) ?? []), [alts, onGhosts]);

  const explore = async (name: string) => {
    if (!slug) return;
    ctrl.current?.abort();
    if (alts?.for === name) {
      setAlts(null);
      return;
    }
    const c = new AbortController();
    ctrl.current = c;
    setAlts({ for: name, items: [], phase: "loading" });
    try {
      for await (const ev of streamAlternatives(slug, name, c.signal)) {
        if (ev.type === "alternative") setAlts((s) => (s && s.for === name ? { ...s, items: [...s.items, ev.alt] } : s));
        else if (ev.type === "done") setAlts((s) => (s && s.for === name ? { ...s, phase: "done" } : s));
        else setAlts((s) => (s && s.for === name ? { ...s, phase: "error", error: ev.message } : s));
      }
    } catch (e) {
      if (!c.signal.aborted) setAlts((s) => (s && s.for === name ? { ...s, phase: "error", error: e instanceof Error ? e.message : "Failed" } : s));
    }
  };

  const swap = async (from: string, alt: Alternative) => {
    if (!slug) return;
    const before = rows;
    const to = [alt.name, alt.area, alt.mustTry];
    setSwapping(alt.name);
    // Optimistic: morph the alternative card into the row slot.
    onRowsChange(rows.map((r) => (r[0] === from ? to : r)).filter((r, i, all) => all.findIndex((x) => x[0] === r[0]) === i));
    setAlts(null);
    try {
      onRowsChange(await swapRestaurant(slug, from, to));
      onToast(`Swapped in ${alt.name}`, "ok");
    } catch (e) {
      onRowsChange(before);
      onToast(e instanceof Error ? e.message : "Swap failed", "err");
    } finally {
      setSwapping(null);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
      className="rounded-card border border-ink-900/8 bg-white/70 p-4"
    >
      <h3 className="mb-1 flex items-baseline justify-between font-serif text-[22px] text-ink-900">
        Where to eat
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-300 [@media(pointer:coarse)]:hidden">{canExplore ? "hover for options" : ""}</span>
      </h3>
      <LayoutGroup id="restaurants">
        <motion.ul layout className="divide-y divide-ink-900/6" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }}>
          <AnimatePresence initial={false}>
            {rows.map(([name, area, mustTry]) => {
              const open = alts?.for === name;
              return (
                <motion.li
                  key={name}
                  layout
                  layoutId={`rest-${name}`}
                  variants={{ hidden: { opacity: 0, x: -12 }, show: { opacity: 1, x: 0 } }}
                  exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
                  transition={spring}
                  className={`group relative -mx-2 rounded-xl px-2 py-2.5 transition-colors ${open ? "bg-amber-500/6" : "hover:bg-cream-100/70"} ${swapping === name ? "atlas-swap-glow" : ""}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 text-[13.5px]">
                      <span className="font-medium text-ink-900">{name}</span>
                      {mustTry && <span className="text-ink-500"> — {mustTry}</span>}
                      {area && <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-300">{area}</p>}
                    </div>
                  </div>
                  <div className={`mt-2 flex flex-wrap items-center gap-1 transition-all duration-300 ease-out ${open ? "" : HOVER_REVEAL}`}>
                    <ReviewLinks name={name} destination={destination} />
                    {canExplore && (
                      <motion.button
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => explore(name)}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold shadow-sm ${
                          open ? "bg-ink-900 text-white" : "bg-amber-600 text-white hover:bg-amber-700"
                        }`}
                      >
                        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={spring} aria-hidden>
                          ⇄
                        </motion.span>
                        {open ? "Close" : "Alternatives"}
                      </motion.button>
                    )}
                  </div>

                  <AnimatePresence>
                    {open && alts && (
                      <motion.div
                        key="alts"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 300, damping: 32 }}
                        className="overflow-hidden"
                      >
                        <div className="relative mt-3 space-y-2 border-l-2 border-amber-600/30 pl-3">
                          {alts.items.map((alt, i) => (
                            <motion.div
                              key={alt.name}
                              layoutId={`rest-${alt.name}`}
                              initial={{ opacity: 0, y: 18, scale: 0.95, filter: "blur(4px)" }}
                              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                              transition={{ ...spring, delay: i * 0.03 }}
                              className="rounded-xl border border-ink-900/8 bg-white p-3 shadow-[0_8px_24px_-16px_rgba(31,26,20,0.4)]"
                            >
                              <div className="min-w-0 text-[13px]">
                                <p className="font-medium text-ink-900">{alt.name}</p>
                                <p className="text-ink-500">
                                  {alt.mustTry}
                                  {alt.area && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-300"> · {alt.area}</span>}
                                </p>
                                {alt.why && (
                                  <motion.span
                                    initial={{ opacity: 0, x: -6 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ ...spring, delay: 0.15 }}
                                    className="mt-1.5 inline-block rounded-full bg-sage-500/10 px-2 py-0.5 text-[11px] font-medium text-sage-500"
                                  >
                                    {alt.why}
                                  </motion.span>
                                )}
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-1">
                                <ReviewLinks name={alt.name} destination={destination} compact />
                                {canEdit && (
                                  <motion.button
                                    type="button"
                                    whileHover={{ scale: 1.04 }}
                                    whileTap={{ scale: 0.94 }}
                                    onClick={() => swap(name, alt)}
                                    className="ml-auto h-7 rounded-full bg-ink-900 px-3 text-[11.5px] font-semibold text-white"
                                  >
                                    Swap in
                                  </motion.button>
                                )}
                              </div>
                            </motion.div>
                          ))}
                          {alts.phase === "loading" &&
                            Array.from({ length: Math.max(0, 3 - alts.items.length) }, (_, i) => (
                              <motion.div
                                key={`sk-${i}`}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="rounded-xl border border-dashed border-ink-900/10 p-3"
                              >
                                <div className="atlas-shimmer h-3.5 w-1/2 rounded" />
                                <div className="atlas-shimmer mt-2 h-3 w-3/4 rounded" />
                              </motion.div>
                            ))}
                          {alts.phase === "loading" && <p className="text-[11.5px] text-ink-300">Searching nearby…</p>}
                          {alts.phase === "error" && <p className="text-[12.5px] text-rose-500">{alts.error}</p>}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ul>
      </LayoutGroup>
    </motion.section>
  );
}
