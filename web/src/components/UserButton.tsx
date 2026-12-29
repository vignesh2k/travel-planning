"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";


export function UserButton({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const initial = email.slice(0, 1).toUpperCase() || "·";

  const signOut = async () => {
    const result = await fetch("/auth/logout", { method: "POST" });
    if (!result.ok) return;
    router.replace("/auth/signin");
    router.refresh();
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Account"
        className="grid size-9 place-items-center rounded-full border border-ink-900/10 bg-white/70 text-[13px] font-semibold text-ink-700 hover:border-ink-900/25"
      >
        {initial}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            className="absolute right-0 top-11 z-30 w-60 origin-top-right rounded-card border border-ink-900/10 bg-white p-2 shadow-xl"
          >
            <p className="truncate px-2 py-1.5 text-[12.5px] text-ink-500">{email}</p>
            <Link href="/profile" className="block rounded-lg px-2 py-1.5 text-[13px] text-ink-900 hover:bg-cream-100">
              Travel preferences
            </Link>
            <Link href="/today" className="block rounded-lg px-2 py-1.5 text-[13px] text-ink-900 hover:bg-cream-100">
              Today
            </Link>
            <button type="button" onClick={signOut} className="w-full rounded-lg px-2 py-1.5 text-left text-[13px] text-ink-900 hover:bg-cream-100">
              Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
