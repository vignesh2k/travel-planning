import "server-only";

import { Font } from "@react-pdf/renderer";

/**
 * Fonts for the guide. We fetch full (non-subset) TTFs from jsDelivr's mirror of google/fonts once per
 * process, hand them to react-pdf as data URLs, and fall back to the built-in PDF fonts if anything is
 * slow or missing — so rendering never fails because of a font CDN.
 */
const CDN = "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl";
const REMOTE = {
  serif: [
    { src: `${CDN}/instrumentserif/InstrumentSerif-Regular.ttf`, fontStyle: "normal" },
    { src: `${CDN}/instrumentserif/InstrumentSerif-Italic.ttf`, fontStyle: "italic" },
  ],
  sans: [
    { src: `${CDN}/lato/Lato-Regular.ttf`, fontWeight: 400 },
    { src: `${CDN}/lato/Lato-Bold.ttf`, fontWeight: 700 },
  ],
  mono: [{ src: `${CDN}/ibmplexmono/IBMPlexMono-Medium.ttf`, fontWeight: 400 }],
} as const;

export interface GuideFonts {
  serif: string;
  sans: string;
  mono: string;
  /** True when using the built-in WinAnsi fonts; text must then be sanitised (see `pdfSafe`). */
  builtin: boolean;
}

const BUILTIN: GuideFonts = { serif: "Times-Roman", sans: "Helvetica", mono: "Courier", builtin: true };
const CUSTOM: GuideFonts = { serif: "AtlasSerif", sans: "AtlasSans", mono: "AtlasMono", builtin: false };

let ready: Promise<GuideFonts> | null = null;
let hyphenationSet = false;

async function fetchDataUrl(url: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`font ${res.status}`);
  return `data:font/ttf;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
}

async function load(): Promise<GuideFonts> {
  const signal = AbortSignal.timeout(6000);
  const fetchAll = <T extends { src: string }>(list: readonly T[]) =>
    Promise.all(list.map(async (f) => ({ ...f, src: await fetchDataUrl(f.src, signal) })));
  const [serif, sans, mono] = await Promise.all([fetchAll(REMOTE.serif), fetchAll(REMOTE.sans), fetchAll(REMOTE.mono)]);
  Font.register({ family: CUSTOM.serif, fonts: serif });
  Font.register({ family: CUSTOM.sans, fonts: sans });
  Font.register({ family: CUSTOM.mono, fonts: mono });
  return CUSTOM;
}

export async function guideFonts(): Promise<GuideFonts> {
  if (!hyphenationSet) {
    // Never split words across lines with hyphens; place names read badly broken.
    Font.registerHyphenationCallback((word) => [word]);
    hyphenationSet = true;
  }
  if (process.env.ATLAS_GUIDE_BUILTIN_FONTS === "1") return BUILTIN;
  ready ??= load().catch((e) => {
    console.warn("[guide] remote fonts unavailable, using built-ins:", e instanceof Error ? e.message : e);
    ready = null; // try again on the next build
    return BUILTIN;
  });
  return ready;
}

const REPLACE: [RegExp, string][] = [
  [/[→⟶➔]/g, "->"],
  [/[←]/g, "<-"],
  [/[≈]/g, "~"],
  [/[\u2009\u202f\u00a0]/g, " "],
];

/** Map symbols our fonts lack; with built-in PDF fonts (WinAnsi only) also drop anything unprintable. */
export function pdfSafe(text: string, fonts: GuideFonts): string {
  let out = text;
  for (const [re, to] of REPLACE) out = out.replace(re, to);
  if (!fonts.builtin) return out;
  // Keep Latin-1 plus the WinAnsi extras (curly quotes, dashes, bullet, ellipsis, euro, etc.).
  return out.replace(/[^\u0000-\u00ff\u2013\u2014\u2018\u2019\u201a\u201c\u201d\u201e\u2020\u2021\u2022\u2026\u2030\u2039\u203a\u20ac\u2122\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc]/g, "");
}
