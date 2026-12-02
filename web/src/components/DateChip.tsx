"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";

import { setTripStartDate } from "@/lib/client-api";

function label(start: string, days: number) {
  const a = new Date(`${start}T12:00:00`);
  const b = new Date(a);
  b.setDate(a.getDate() + Math.max(days, 1) - 1);
  const f = (d: Date, withMonth: boolean) => d.toLocaleDateString("en-GB", { day: "numeric", ...(withMonth ? { month: "short" } : {}) });
  return a.getMonth() === b.getMonth() ? `${f(a, false)}–${f(b, true)}` : `${f(a, true)} – ${f(b, true)}`;
}

/** Trip dates: a chip that opens the native date picker; owner edits save immediately. */
export function DateChip({ slug, startDate, days, canEdit, onChange }: { slug: string | null; startDate: string | null; days: number; canEdit: boolean; onChange: (d: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  if (!canEdit) return startDate ? <span>{label(startDate, days)}</span> : null;

  const save = async (value: string) => {
    if (!slug) return;
    const next = value || null;
    const prev = startDate;
    onChange(next);
    setSaving(true);
    setError(false);
    try {
      await setTripStartDate(slug, next);
    } catch {
      onChange(prev);
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <span className="relative inline-flex items-center">
      <motion.button
        type="button"
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => input.current?.showPicker?.() ?? input.current?.focus()}
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium transition-colors ${
          startDate ? "bg-cream-100 text-ink-700 hover:bg-cream-200" : "border border-dashed border-amber-600/50 text-amber-700 hover:bg-amber-500/5"
        } ${error ? "!border-rose-500 !text-rose-500" : ""}`}
      >
        <span aria-hidden>📅</span>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={startDate ?? "none"} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }}>
            {startDate ? label(startDate, days) : "Add dates"}
          </motion.span>
        </AnimatePresence>
        {saving && <span className="ml-0.5 size-2.5 animate-spin rounded-full border border-ink-300 border-t-transparent" />}
      </motion.button>
      <input
        ref={input}
        type="date"
        value={startDate ?? ""}
        onChange={(e) => void save(e.target.value)}
        aria-label="Trip start date"
        className="pointer-events-none absolute inset-0 opacity-0"
        tabIndex={-1}
      />
    </span>
  );
}
