// Pure, dependency-free brief helpers (unit-tested; safe for any runtime).

const STOP = String.raw`(?=\s+(?:with|for|and|in|on|during|from)\b|[,.;!\n]|$)`;
const DEST = String.raw`([A-Za-zÀ-ÿ'’\- ]{2,60}?)`;

const PATTERNS: { re: RegExp; days: (m: RegExpMatchArray) => number; dest: number }[] = [
  { re: new RegExp(String.raw`(\d{1,2})\s*(?:-\s*)?(?:days?|nights?)\s+(?:in|around|across|exploring)\s+${DEST}${STOP}`, "i"), days: (m) => Number(m[1]), dest: 2 },
  { re: new RegExp(String.raw`\b(?:a|one)\s+week\s+in\s+${DEST}${STOP}`, "i"), days: () => 7, dest: 1 },
  { re: new RegExp(String.raw`\b(?:two|2)\s+weeks\s+in\s+${DEST}${STOP}`, "i"), days: () => 14, dest: 1 },
  { re: new RegExp(String.raw`\blong\s+weekend\s+in\s+${DEST}${STOP}`, "i"), days: () => 3, dest: 1 },
  { re: new RegExp(String.raw`\bweekend\s+in\s+${DEST}${STOP}`, "i"), days: () => 2, dest: 1 },
  { re: new RegExp(String.raw`^\s*${DEST}\s+for\s+(\d{1,2})\s*(?:days?|nights?)`, "i"), days: (m) => Number(m[2]), dest: 1 },
  { re: new RegExp(String.raw`^\s*${DEST}\s+for\s+(?:a|one)\s+week\b`, "i"), days: () => 7, dest: 1 },
];

/** Fast regex pass so the stream can start before the model parses the brief. */
export function quickBrief(text: string): { destination: string | null; days: number | null } {
  for (const p of PATTERNS) {
    const m = text.match(p.re);
    if (m) {
      const destination = m[p.dest].trim().replace(/\s+/g, " ");
      if (destination) return { destination, days: clampDays(p.days(m)) };
    }
  }
  return { destination: null, days: null };
}

export function clampDays(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1) return 4;
  return Math.min(n, 21);
}
