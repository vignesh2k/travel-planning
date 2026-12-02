"use client";

import { motion } from "motion/react";

import { reviewLinks } from "@/lib/sources";

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="size-3" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.8.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.96 10.71A5.4 5.4 0 0 1 3.68 9c0-.59.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.04l3-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

function OwlMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-3" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#34E0A1" />
      <circle cx="8" cy="12.5" r="3.2" fill="#fff" stroke="#000" strokeWidth="1.2" />
      <circle cx="16" cy="12.5" r="3.2" fill="#fff" stroke="#000" strokeWidth="1.2" />
      <circle cx="8" cy="12.5" r="1.3" />
      <circle cx="16" cy="12.5" r="1.3" />
      <path d="M10.6 16.5 12 18l1.4-1.5" fill="none" stroke="#000" strokeWidth="1.2" />
    </svg>
  );
}

const pill =
  "inline-flex h-7 items-center gap-1.5 rounded-full border border-ink-900/10 bg-white px-2.5 text-[11.5px] font-medium text-ink-700 shadow-sm hover:border-ink-900/25 hover:text-ink-900";

/** Google Maps reviews + Tripadvisor search, opened in a new tab. */
export function ReviewLinks({ name, destination, compact = false }: { name: string; destination: string; compact?: boolean }) {
  const links = reviewLinks(name, destination);
  return (
    <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      <motion.a whileHover={{ y: -2 }} whileTap={{ scale: 0.94 }} href={links.google} target="_blank" rel="noopener noreferrer" className={pill} title={`Google reviews for ${name}`}>
        <GoogleMark />
        {!compact && "Reviews"}
      </motion.a>
      <motion.a whileHover={{ y: -2 }} whileTap={{ scale: 0.94 }} href={links.tripadvisor} target="_blank" rel="noopener noreferrer" className={pill} title={`${name} on Tripadvisor`}>
        <OwlMark />
        {!compact && "Tripadvisor"}
      </motion.a>
    </span>
  );
}
