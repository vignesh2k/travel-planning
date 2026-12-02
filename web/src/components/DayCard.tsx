"use client";

import { motion } from "motion/react";

import type { ItineraryDay } from "@/lib/types";

const TIME_ICON: Record<string, string> = { Morning: "☀︎", Afternoon: "◐", Evening: "☾" };

export function DayCard({
  day,
  date,
  active,
  onSelect,
  onHoverText,
}: {
  day: ItineraryDay;
  date?: string | null;
  active: boolean;
  onSelect: () => void;
  onHoverText?: (text: string | null) => void;
}) {
  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      onClick={onSelect}
      className={`group cursor-pointer rounded-card border bg-white/80 p-4 shadow-[0_1px_0_rgba(31,26,20,0.04)] backdrop-blur transition-[border-color,box-shadow] duration-200 ${
        active ? "border-amber-600/60 shadow-[0_8px_30px_-12px_rgba(201,100,66,0.45)]" : "border-ink-900/8 hover:border-ink-900/20"
      }`}
    >
      <header className="mb-3 flex items-baseline gap-3">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-full font-mono text-[12px] transition-colors ${
            active ? "bg-amber-600 text-white" : "bg-cream-100 text-ink-700"
          }`}
        >
          {day.number}
        </span>
        <div className="min-w-0">
          <h3 className="font-serif text-[22px] leading-tight text-ink-900">{day.title}</h3>
          {date && <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-300">{date}</p>}
        </div>
      </header>
      <div className="space-y-3">
        {day.bullets.map((g) => (
          <section key={g.time}>
            <h4 className="mb-1 flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-amber-700">
              <span aria-hidden>{TIME_ICON[g.time]}</span>
              {g.time}
            </h4>
            <ul className="space-y-1">
              {g.items.map((item, i) => (
                <li
                  key={i}
                  onMouseEnter={() => onHoverText?.(item)}
                  onMouseLeave={() => onHoverText?.(null)}
                  className="relative pl-3 text-[14px] leading-[1.45] text-ink-700 before:absolute before:left-0 before:top-[0.6em] before:size-1 before:rounded-full before:bg-ink-300"
                >
                  {item}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </motion.article>
  );
}

export function DaySkeleton({ number }: { number: number }) {
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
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
