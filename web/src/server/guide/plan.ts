import "server-only";

import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";

import {
  type GuideCosts,
  type GuideDay,
  type GuideSections,
  normalizeCosts,
  normalizeGuideDay,
} from "@/lib/guide-options";
import type { ItineraryDay } from "@/lib/types";

import { MODELS } from "../models";
import { openrouter } from "../openrouter";

/** Day writer model. Measured on one Porto day: muse-ember ~10s (richer output) vs muse-spark ~13s, so fast wins. */
export const GUIDE_MODEL: string = process.env.ATLAS_GUIDE_MODEL || MODELS.fast;

const DAY_SYSTEM = `You are Atlas, writing one day of a deep-dive PRINTED travel guide. The traveller already has a high-level itinerary; the print guide goes deeper: real times, named places, opinionated notes.
Return ONE JSON object only. No markdown, no code fences, no prose before or after. Plain text inside strings (no links, no citations).
All places must be real, named and currently open. Times must be realistic and in order.`;

export interface DayInput {
  destination: string;
  totalDays: number;
  style: string;
  label: string;
  day: ItineraryDay | undefined;
  number: number;
  sections: GuideSections;
}

function brief(day: ItineraryDay | undefined): string {
  if (!day) return "(no saved brief for this day; plan it sensibly)";
  return [`Title: ${day.title}`, ...day.bullets.map((b) => `${b.time}: ${b.items.join(" | ")}`)].join("\n");
}

export function dayPrompt(i: DayInput): string {
  const keys = ['"title": "<evocative title, max 6 words>"', '"intro": "<one or two sentences setting up the day>"'];
  const rules = ["- schedule: 8-12 items from breakfast to night, each {time:\"HH:MM\", activity, note}. note is optional (\"\" if none): a booking, walking time, or caveat."];
  keys.push('"schedule": [{"time":"09:00","activity":"<concrete, named>","note":"<optional>"}]');
  if (i.sections.food) {
    keys.push('"food_spots": [{"name":"<real place>","area":"<neighbourhood>","meal":"Breakfast|Lunch|Dinner|Coffee|Snack","notes":"<1-2 sentences: key dish, vibe, rough price like ~€20pp>"}]');
    rules.push("- food_spots: 2-4 real, named places, ideally one per meal, matching the schedule.");
  }
  if (i.sections.photos) {
    keys.push('"photo_spots": [{"location":"<specific named spot>","best_time":"<e.g. golden hour, 07:30>","what":"<what to shoot, lens or angle hint>"}]');
    rules.push("- photo_spots: 2-3 specific named spots with the best time.");
  }
  if (i.sections.tips) {
    keys.push('"tips": ["<short actionable tip>"]');
    rules.push("- tips: 0-4 short tips ONLY when something specific to THIS day warrants prep (cash only, book ahead, layers for altitude). Return [] if nothing special; no generic travel advice.");
  }
  return `Trip: ${i.totalDays} days in ${i.destination}. Traveller's style: ${i.style || "balanced"}.
Write the print guide for ${i.label} only.

Saved brief for this day (build on it for continuity; do not copy it verbatim):
${brief(i.day)}

Return a JSON object with exactly these keys:
{${keys.join(", ")}}

Rules:
${rules.join("\n")}`;
}

function parseObject(raw: string): unknown {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON in response");
  return JSON.parse(raw.slice(start, end + 1));
}

async function jsonCall(model: string, system: string, user: string, maxTokens: number, signal: AbortSignal): Promise<unknown> {
  const res = await openrouter().chat.completions.create(
    {
      model,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      reasoning: { effort: "low", exclude: true },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    } as ChatCompletionCreateParamsNonStreaming,
    { signal },
  );
  return parseObject(res.choices[0]?.message?.content ?? "");
}

/** One parallel-friendly call per day. Retries once on garbled JSON (the client already retries transport errors). */
export async function generateGuideDay(i: DayInput, signal: AbortSignal, model = GUIDE_MODEL): Promise<GuideDay> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal.aborted) throw signal.reason ?? new Error("Aborted");
    try {
      const raw = await jsonCall(model, DAY_SYSTEM, dayPrompt(i), 8000, signal);
      const day = normalizeGuideDay(raw, i.number, i.label, i.day?.title ?? `Day ${i.number}`);
      if (day.schedule.length < 3) throw new Error("Schedule came back too thin");
      return day;
    } catch (e) {
      lastError = e;
      if (signal.aborted) throw e;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Day generation failed");
}

/** When the model fails twice, print the saved itinerary for that day rather than leaving a gap. */
export function fallbackGuideDay(number: number, label: string, day: ItineraryDay | undefined): GuideDay {
  const anchor: Record<string, string> = { Morning: "Morning", Afternoon: "Afternoon", Evening: "Evening" };
  return {
    number,
    label,
    title: day?.title ?? `Day ${number}`,
    intro: "",
    schedule: (day?.bullets ?? []).flatMap((b) => b.items.map((activity, j) => ({ time: j === 0 ? anchor[b.time] : "", activity, note: "" }))),
    food: [],
    photos: [],
    tips: [],
  };
}

const COST_SYSTEM = "You estimate travel costs for a printed guide. Return ONE flat JSON object only, no prose.";

export async function estimateGuideCosts(
  input: { destination: string; days: number; style: string; hotels: string[]; dayTitles: string[] },
  signal: AbortSignal,
  model = GUIDE_MODEL,
): Promise<GuideCosts | null> {
  const user = `Destination: ${input.destination}
Days: ${input.days} (${Math.max(1, input.days - 1)} nights)
Travel style: ${input.style || "balanced, mid-range"}
Day plans: ${input.dayTitles.join("; ") || "(none)"}
Hotels being considered: ${input.hotels.join("; ") || "(none picked)"}

Estimate TRIP TOTALS per traveller in the destination's local currency. Lodging = all nights, per traveller, assuming a shared double room at the travel-style tier.
Return exactly: {"currency":"<ISO 4217>","lodging":<int>,"food":<int>,"activities":<int>,"transport":<int>,"note":"<one short sentence on assumptions>"}
Round to natural increments. Transport covers local transit and taxis, not flights.`;
  return normalizeCosts(await jsonCall(model, COST_SYSTEM, user, 4000, signal));
}
