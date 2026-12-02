"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

const CHIPS = ["Make day 2 more relaxed", "Swap a dinner for something cheaper", "Add a sunset viewpoint", "More hidden gems, fewer tourist spots"];

export function RefineBar({ onSubmit, busy }: { onSubmit: (instruction: string) => Promise<void>; busy: boolean }) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);

  const submit = async (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setValue("");
    await onSubmit(t);
  };

  return (
    <div className="space-y-2">
      <AnimatePresence>
        {focused && !value && !busy && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
          >
            {CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => submit(c)}
                className="shrink-0 rounded-full border border-ink-900/10 bg-white px-3 py-1 text-[12px] text-ink-700 hover:border-amber-600/50 hover:text-amber-700"
              >
                {c}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(value);
        }}
        className={`relative flex items-center gap-2 overflow-hidden rounded-full border bg-white py-1.5 pl-4 pr-1.5 shadow-sm transition-colors ${
          focused ? "border-amber-600/60" : "border-ink-900/10"
        }`}
      >
        {busy && <div className="atlas-shimmer pointer-events-none absolute inset-0 opacity-60" />}
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          disabled={busy}
          placeholder={busy ? "Reworking your plan…" : "Ask for a change…"}
          aria-label="Ask for a change to this plan"
          className="relative min-w-0 flex-1 bg-transparent text-[14px] text-ink-900 outline-none placeholder:text-ink-300"
        />
        <button
          type="submit"
          disabled={busy || !value.trim()}
          className="relative grid size-8 shrink-0 place-items-center rounded-full bg-ink-900 text-white transition-opacity disabled:opacity-30"
          aria-label="Apply change"
        >
          {busy ? <span className="size-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <span aria-hidden>↑</span>}
        </button>
      </form>
    </div>
  );
}
