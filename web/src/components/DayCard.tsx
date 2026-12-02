"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { PLACE_CATEGORY_EMOJI } from "@/lib/place-category";
import { activityId } from "@/lib/planning";
import type { ItineraryDay, Place, TripPlanningState } from "@/lib/types";

import { StatusDot } from "./ChecklistPanel";

import { ReviewLinks } from "./ReviewLinks";

const TIME_ICON: Record<string, string> = { Morning: "☀︎", Afternoon: "◐", Evening: "☾" };
const spring = { type: "spring" as const, stiffness: 260, damping: 26 };

export function DayCard({
  day,
  date,
  active,
  flash,
  planning,
  places,
  destination,
  onSelect,
  onHoverText,
  onPlace,
}: {
  day: ItineraryDay;
  date?: string | null;
  active: boolean;
  flash?: boolean;
  planning?: TripPlanningState;
  places: Place[];
  destination: string;
  onSelect: () => void;
  onHoverText?: (text: string | null) => void;
  onPlace: (name: string) => void;
}) {
  const [openChip, setOpenChip] = useState<string | null>(null);

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 28, scale: 0.96, rotateX: -8 }}
      animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
      whileHover={{ y: -2 }}
      transition={spring}
      style={{ transformPerspective: 900 }}
      onClick={onSelect}
      className={`group relative cursor-pointer overflow-hidden rounded-card border bg-white/80 p-4 backdrop-blur transition-[border-color,box-shadow] duration-300 ${
        active ? "border-amber-600/60 shadow-[0_12px_40px_-14px_rgba(201,100,66,0.55)]" : "border-ink-900/8 shadow-[0_1px_0_rgba(31,26,20,0.04)] hover:border-ink-900/20 hover:shadow-[0_14px_30px_-20px_rgba(31,26,20,0.45)]"
      }`}
    >
      {flash && <span className="atlas-flash pointer-events-none absolute inset-0" aria-hidden />}
      <header className="mb-3 flex items-baseline gap-3">
        <motion.span
          animate={active ? { scale: [1, 1.25, 1], rotate: [0, -8, 0] } : { scale: 1 }}
          transition={{ duration: 0.45 }}
          className={`grid size-8 shrink-0 place-items-center rounded-full font-mono text-[12px] transition-colors duration-300 ${
            active ? "bg-amber-600 text-white" : "bg-cream-100 text-ink-700"
          }`}
        >
          {day.number}
        </motion.span>
        <div className="min-w-0">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.h3
              key={day.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="font-serif text-[22px] leading-tight text-ink-900"
            >
              {day.title}
            </motion.h3>
          </AnimatePresence>
          {date && <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-300">{date}</p>}
        </div>
      </header>

      <motion.div className="space-y-3" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.035, delayChildren: 0.08 } } }}>
        {day.bullets.map((g) => (
          <section key={g.time}>
            <motion.h4
              variants={{ hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0 } }}
              className="mb-1 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-amber-700"
            >
              <motion.span variants={{ hidden: { rotate: -90, scale: 0 }, show: { rotate: 0, scale: 1 } }} aria-hidden>
                {TIME_ICON[g.time]}
              </motion.span>
              {g.time}
            </motion.h4>
            <ul className="space-y-1">
              {g.items.map((item, i) => (
                <motion.li
                  key={`${i}-${item}`}
                  variants={{ hidden: { opacity: 0, y: 6, filter: "blur(3px)" }, show: { opacity: 1, y: 0, filter: "blur(0px)" } }}
                  onMouseEnter={() => onHoverText?.(item)}
                  onMouseLeave={() => onHoverText?.(null)}
                  className="relative rounded-md pl-3 text-[14px] leading-[1.45] text-ink-700 transition-colors duration-200 before:absolute before:left-0 before:top-[0.6em] before:size-1 before:rounded-full before:bg-ink-300 before:transition-all hover:bg-amber-500/5 hover:text-ink-900 hover:before:scale-150 hover:before:bg-amber-600"
                >
                  {(() => {
                    const st = planning?.statuses[activityId(day.number, g.time, i)];
                    return st ? <StatusDot status={st} className="mr-1.5 inline-block translate-y-[-1px]" /> : null;
                  })()}
                  {item}
                </motion.li>
              ))}
            </ul>
          </section>
        ))}
      </motion.div>

      {places.length > 0 && (
        <motion.div
          className="mt-3 flex flex-wrap gap-1.5 border-t border-ink-900/6 pt-3"
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.05, delayChildren: 0.2 } } }}
        >
          {places.map((p) => {
            const short = p.name.split(",")[0];
            const open = openChip === p.name;
            return (
              <motion.div
                key={p.name}
                layout
                variants={{ hidden: { opacity: 0, scale: 0.6 }, show: { opacity: 1, scale: 1 } }}
                transition={spring}
                onMouseEnter={() => setOpenChip(p.name)}
                onMouseLeave={() => setOpenChip(null)}
                className={`flex items-center gap-1 rounded-full border text-[12px] transition-colors ${
                  open ? "border-amber-600/40 bg-white pr-1" : "border-transparent bg-cream-100"
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlace(p.name);
                  }}
                  title={p.description}
                  className="flex items-center gap-1 py-1 pl-2 pr-2.5 text-ink-700 hover:text-ink-900"
                >
                  <span aria-hidden>{PLACE_CATEGORY_EMOJI[p.category]}</span>
                  {short}
                </button>
                <AnimatePresence>
                  {open && (
                    <motion.span
                      initial={{ opacity: 0, width: 0 }}
                      animate={{ opacity: 1, width: "auto" }}
                      exit={{ opacity: 0, width: 0 }}
                      className="overflow-hidden"
                    >
                      <ReviewLinks name={p.name} destination={destination} compact />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </motion.article>
  );
}

export function DaySkeleton({ number }: { number: number }) {
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }}
      className="rounded-card border border-dashed border-ink-900/10 bg-white/40 p-4"
    >
      <div className="mb-3 flex items-center gap-3">
        <span className="grid size-8 place-items-center rounded-full bg-cream-100 font-mono text-[12px] text-ink-300">{number}</span>
        <div className="atlas-shimmer h-5 w-40 rounded" />
      </div>
      <div className="space-y-2">
        <div className="atlas-shimmer h-3 w-11/12 rounded" />
        <div className="atlas-shimmer h-3 w-9/12 rounded" />
        <div className="atlas-shimmer h-3 w-10/12 rounded" />
      </div>
    </motion.div>
  );
}
