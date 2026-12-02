"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";

import type { BudgetTier, Pace, UserProfile } from "@/lib/types";

const BUDGETS: { key: BudgetTier; label: string; hint: string }[] = [
  { key: "cheap", label: "Shoestring", hint: "Street food, hostels" },
  { key: "mid", label: "Comfortable", hint: "Nice but sensible" },
  { key: "premium", label: "Treat myself", hint: "The good stuff" },
];
const PACES: { key: Pace; label: string; hint: string }[] = [
  { key: "relaxed", label: "Relaxed", hint: "Long lunches" },
  { key: "balanced", label: "Balanced", hint: "A bit of both" },
  { key: "packed", label: "Packed", hint: "See everything" },
];
const SUGGESTED = ["food", "coffee", "museums", "architecture", "hiking", "photography", "nightlife", "markets", "design", "history", "beaches", "live music"];
const spring = { type: "spring" as const, stiffness: 380, damping: 30 };

function Segmented<T extends string>({ id, value, options, onChange }: { id: string; value: T | null; options: { key: T; label: string; hint: string }[]; onChange: (v: T | null) => void }) {
  return (
    <LayoutGroup id={id}>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-cream-100 p-1">
        {options.map((o) => {
          const on = value === o.key;
          return (
            <button key={o.key} type="button" onClick={() => onChange(on ? null : o.key)} className="relative rounded-xl px-2 py-2.5 text-left">
              {on && <motion.span layoutId="seg" transition={spring} className="absolute inset-0 rounded-xl bg-white shadow-sm" />}
              <span className="relative block text-[13.5px] font-semibold text-ink-900">{o.label}</span>
              <span className="relative block text-[11.5px] text-ink-500">{o.hint}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

export function ProfileForm({ initial, email }: { initial: UserProfile | null; email: string }) {
  const [diet, setDiet] = useState(initial?.diet ?? "");
  const [budget, setBudget] = useState<BudgetTier | null>(initial?.budget ?? null);
  const [pace, setPace] = useState<Pace | null>(initial?.pace ?? null);
  const [interests, setInterests] = useState<string[]>(initial?.interests ?? []);
  const [custom, setCustom] = useState("");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const toggle = (i: string) => setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].slice(0, 12)));
  const addCustom = () => {
    const t = custom.trim().toLowerCase();
    if (t && !interests.includes(t)) setInterests((c) => [...c, t].slice(0, 12));
    setCustom("");
  };

  const save = async () => {
    setState("saving");
    try {
      const res = await fetch("/api/me/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diet, budget, pace, interests, notes }),
      });
      if (!res.ok) throw new Error();
      setState("saved");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("error");
    }
  };

  const chips = [...new Set([...SUGGESTED, ...interests])];

  return (
    <main className="min-h-[100dvh] bg-cream-50 px-5 pb-20 pt-8">
      <div className="mx-auto max-w-[620px]">
        <Link href="/" className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-ink-300 hover:text-amber-700">
          ← Atlas
        </Link>
        <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-2 font-serif text-[52px] leading-none text-ink-900">
          How you <em className="text-amber-600">travel</em>
        </motion.h1>
        <p className="mt-3 text-[14.5px] text-ink-500">Atlas folds this into every plan, so you don&apos;t have to repeat yourself. Signed in as {email}.</p>

        <motion.div
          className="mt-8 space-y-7"
          initial="hidden"
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 0.1 } } }}
        >
          {[
            {
              label: "Food",
              body: (
                <input
                  value={diet}
                  onChange={(e) => setDiet(e.target.value)}
                  placeholder="e.g. vegetarian, no seafood, loves spicy"
                  className="h-11 w-full rounded-xl border border-ink-900/10 bg-white px-4 text-[14.5px] outline-none transition-colors focus:border-amber-600/50"
                />
              ),
            },
            { label: "Budget", body: <Segmented id="budget" value={budget} options={BUDGETS} onChange={setBudget} /> },
            { label: "Pace", body: <Segmented id="pace" value={pace} options={PACES} onChange={setPace} /> },
            {
              label: "Interests",
              body: (
                <div>
                  <div className="flex flex-wrap gap-1.5">
                    <AnimatePresence initial={false}>
                      {chips.map((c) => {
                        const on = interests.includes(c);
                        return (
                          <motion.button
                            key={c}
                            layout
                            type="button"
                            initial={{ opacity: 0, scale: 0.6 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.6 }}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => toggle(c)}
                            className={`rounded-full border px-3 py-1.5 text-[13px] transition-colors ${
                              on ? "border-amber-600 bg-amber-600 text-white" : "border-ink-900/10 bg-white text-ink-700 hover:border-ink-900/25"
                            }`}
                          >
                            {on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="mr-1 inline-block">✓</motion.span>}
                            {c}
                          </motion.button>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addCustom();
                    }}
                    className="mt-2 flex gap-2"
                  >
                    <input
                      value={custom}
                      onChange={(e) => setCustom(e.target.value)}
                      placeholder="Add your own…"
                      maxLength={40}
                      className="h-9 min-w-0 flex-1 rounded-full border border-ink-900/10 bg-white px-4 text-[13px] outline-none focus:border-amber-600/50"
                    />
                    <button type="submit" className="h-9 rounded-full border border-ink-900/10 bg-white px-4 text-[13px] text-ink-700 hover:border-ink-900/25">
                      Add
                    </button>
                  </form>
                </div>
              ),
            },
            {
              label: "Anything else",
              body: (
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="e.g. travelling with a toddler, hate early starts, love a good view"
                  className="w-full resize-none rounded-xl border border-ink-900/10 bg-white px-4 py-3 text-[14.5px] outline-none focus:border-amber-600/50"
                />
              ),
            },
          ].map((f) => (
            <motion.section key={f.label} variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }}>
              <h2 className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-ink-300">{f.label}</h2>
              {f.body}
            </motion.section>
          ))}
        </motion.div>

        <div className="mt-9 flex items-center gap-3">
          <motion.button
            type="button"
            onClick={save}
            disabled={state === "saving"}
            whileTap={{ scale: 0.96 }}
            className="relative h-11 overflow-hidden rounded-full bg-ink-900 px-6 text-[14px] font-semibold text-white disabled:opacity-60"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={state}
                initial={{ y: 16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -16, opacity: 0 }}
                className="block"
              >
                {{ idle: "Save preferences", saving: "Saving…", saved: "Saved ✓", error: "Try again" }[state]}
              </motion.span>
            </AnimatePresence>
          </motion.button>
          {state === "error" && <span className="text-[13px] text-rose-500">Couldn&apos;t save.</span>}
        </div>
      </div>
    </main>
  );
}
