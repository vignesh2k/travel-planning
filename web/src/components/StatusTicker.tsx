"use client";

import { AnimatePresence, motion } from "motion/react";

export function StatusTicker({ message }: { message: string }) {
  return (
    <div className="flex h-6 items-center gap-2 overflow-hidden text-[13px] text-ink-500" aria-live="polite">
      <span className="relative flex size-2 shrink-0">
        <span className="absolute inset-0 animate-ping rounded-full bg-amber-500/60" />
        <span className="relative size-2 rounded-full bg-amber-600" />
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={message}
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -14, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          className="truncate"
        >
          {message || "Working…"}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
