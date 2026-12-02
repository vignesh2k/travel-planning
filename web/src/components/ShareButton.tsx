"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { share } from "@/lib/client-api";

export function ShareButton({ slug, initialToken }: { slug: string; initialToken: string | null }) {
  const [state, setState] = useState<"idle" | "working" | "copied" | "error">("idle");

  const onClick = async () => {
    setState("working");
    try {
      const out = await share(slug, true);
      const url = out?.share_url ?? `${location.origin}/s/${initialToken}`;
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ url, title: "Trip plan" }).catch(() => {});
        setState("idle");
        return;
      }
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 1800);
    } catch {
      setState("error");
      setTimeout(() => setState("idle"), 2200);
    }
  };

  const label = { idle: "Share", working: "Sharing…", copied: "Link copied", error: "Couldn't share" }[state];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={state === "working"}
      className="relative h-8 overflow-hidden rounded-full border border-ink-900/10 bg-white px-3.5 text-[12.5px] font-medium text-ink-700 hover:border-ink-900/25"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={label} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} className="block">
          {label}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
