"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

const EXAMPLES = [
  "4 days in Lisbon — food, fado and miradouros",
  "Long weekend in Kyoto, temples and tofu",
  "A week in Mexico City with friends",
  "3 days in Copenhagen, design and bakeries",
];

export function Composer({ onSubmit }: { onSubmit: (body: { text: string; start_date?: string }) => void }) {
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [showDate, setShowDate] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    el.style.overflowY = el.scrollHeight > 180 ? "auto" : "hidden";
  }, [text]);

  const submit = () => {
    const t = text.trim();
    if (t.length < 3) return ref.current?.focus();
    onSubmit({ text: t, ...(date ? { start_date: date } : {}) });
  };

  const title = "Where to next?";

  return (
    <div className="w-full max-w-[680px]">
      <motion.h1 layoutId="trip-title" className="text-center font-serif text-[clamp(44px,9vw,88px)] leading-[0.95] tracking-[-0.01em] text-ink-900">
        {title.split(" ").map((word, i) => (
          <motion.span
            key={i}
            className="inline-block whitespace-pre"
            initial={reduce ? false : { opacity: 0, y: 24, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ delay: 0.05 + i * 0.08, type: "spring", stiffness: 200, damping: 22 }}
          >
            {i === 2 ? <em className="text-amber-600">{word}</em> : word}
            {i < 2 ? " " : ""}
          </motion.span>
        ))}
      </motion.h1>
      <motion.p
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.35 }}
        className="mx-auto mt-4 max-w-md text-center text-[15px] text-ink-500"
      >
        Describe the trip in a sentence. Atlas researches it live and drops it on the map as it goes.
      </motion.p>

      <motion.form
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, type: "spring", stiffness: 220, damping: 24 }}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="group mt-8 rounded-[22px] border border-ink-900/10 bg-white/85 p-2 shadow-[0_20px_50px_-24px_rgba(31,26,20,0.35)] backdrop-blur transition-[border-color,box-shadow] focus-within:border-amber-600/50 focus-within:shadow-[0_24px_60px_-20px_rgba(201,100,66,0.35)]"
      >
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          rows={1}
          autoFocus
          placeholder="5 days in Lisbon, food and fado, not too rushed…"
          aria-label="Describe your trip"
          className="block w-full resize-none bg-transparent [scrollbar-width:none] px-4 pb-2 pt-3 text-[17px] leading-relaxed text-ink-900 outline-none placeholder:text-ink-300"
        />
        <div className="flex items-center justify-between gap-2 px-2 pb-1">
          <div className="flex items-center gap-2">
            {showDate ? (
              <motion.input
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Start date"
                className="h-8 rounded-full border border-ink-900/10 bg-cream-50 px-3 text-[12.5px] text-ink-700 outline-none focus:border-amber-600/50"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowDate(true)}
                className="h-8 rounded-full border border-dashed border-ink-900/15 px-3 text-[12.5px] text-ink-500 hover:border-ink-900/30 hover:text-ink-700"
              >
                + Add dates
              </button>
            )}
          </div>
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            disabled={text.trim().length < 3}
            className="flex h-10 items-center gap-2 rounded-full bg-ink-900 px-5 text-[14px] font-semibold text-white transition-[background-color,opacity] hover:bg-amber-700 disabled:opacity-40 disabled:hover:bg-ink-900"
          >
            Plan it <span aria-hidden>→</span>
          </motion.button>
        </div>
      </motion.form>

      <motion.div
        className="mt-4 flex flex-wrap justify-center gap-2"
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.05, delayChildren: 0.45 } } }}
      >
        {EXAMPLES.map((ex) => (
          <motion.button
            key={ex}
            type="button"
            variants={{ hidden: reduce ? {} : { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
            onClick={() => {
              setText(ex);
              ref.current?.focus();
            }}
            className="rounded-full border border-ink-900/8 bg-white/60 px-3 py-1.5 text-[12.5px] text-ink-500 transition-colors hover:border-amber-600/40 hover:bg-white hover:text-ink-900"
          >
            {ex}
          </motion.button>
        ))}
      </motion.div>
    </div>
  );
}
