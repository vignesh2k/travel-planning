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

  // Typewriter placeholder that cycles through example trips while the box is empty.
  const [ph, setPh] = useState("5 days in Lisbon, food and fado, not too rushed…");
  useEffect(() => {
    if (reduce || text) return;
    const phrases = ["5 days in Lisbon, food and fado…", "A slow week in Oaxaca, markets and mezcal…", "Weekend in Edinburgh with my parents…", "10 days in Japan, first time, mid budget…"];
    let p = 0;
    let i = 0;
    let deleting = false;
    const t = window.setInterval(() => {
      const full = phrases[p];
      i += deleting ? -2 : 1;
      if (!deleting && i > full.length + 22) deleting = true; // hold at the end for a beat
      if (deleting && i <= 0) {
        deleting = false;
        i = 0;
        p = (p + 1) % phrases.length;
      }
      setPh(full.slice(0, Math.max(0, Math.min(i, full.length))) + (i < full.length ? "▍" : ""));
    }, 55);
    return () => window.clearInterval(t);
  }, [reduce, text]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    el.style.overflowY = el.scrollHeight > 180 ? "auto" : "hidden";
  }, [text]);

  const [launching, setLaunching] = useState(false);
  const submit = () => {
    const t = text.trim();
    if (t.length < 3) return ref.current?.focus();
    setLaunching(true);
    // Let the "launch" animation play before the view swaps.
    window.setTimeout(() => onSubmit({ text: t, ...(date ? { start_date: date } : {}) }), reduce ? 0 : 320);
  };

  const title = "Where to next?";

  return (
    <div className="w-full max-w-[680px]">
      <motion.h1 layoutId="trip-title" className="text-center font-serif text-[clamp(44px,9vw,88px)] leading-[0.95] tracking-[-0.01em] text-ink-900">
        {title.split(" ").map((word, wi) => (
          <span key={wi} className={`inline-block whitespace-pre ${wi === 2 ? "italic text-amber-600" : ""}`}>
            {word.split("").map((ch, ci) => (
              <motion.span
                key={ci}
                className="inline-block"
                initial={reduce ? false : { opacity: 0, y: 40, rotate: wi === 2 ? 12 : -6, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, rotate: 0, filter: "blur(0px)" }}
                whileHover={reduce ? undefined : { y: -8, rotate: wi === 2 ? -6 : 4, transition: { type: "spring", stiffness: 500, damping: 12 } }}
                transition={{ delay: 0.04 + (wi * 5 + ci) * 0.035, type: "spring", stiffness: 260, damping: 18 }}
              >
                {ch}
              </motion.span>
            ))}
            {wi < 2 ? " " : ""}
          </span>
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
        animate={launching ? { scale: 1.03, y: -12, boxShadow: "0 40px 80px -30px rgba(201,100,66,0.6)" } : { opacity: 1, y: 0 }}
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
          placeholder={ph}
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
            Plan it{" "}
            <motion.span aria-hidden animate={launching ? { x: 60, opacity: 0 } : { x: 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }} className="inline-block">
              →
            </motion.span>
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
            variants={{ hidden: reduce ? {} : { opacity: 0, y: 8, scale: 0.9 }, show: { opacity: 1, y: 0, scale: 1 } }}
            whileHover={{ y: -3, scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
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
