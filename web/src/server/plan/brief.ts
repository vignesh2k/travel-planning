import "server-only";

import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";

import { MODELS } from "../models";
import { openrouter } from "../openrouter";
import { BRIEF_SYSTEM } from "./prompt";
import { clampDays } from "./quick-brief";

export interface ParsedBrief {
  destination: string;
  days: number;
  style: string;
  startDate: string | null;
}

/** Muse Ember turns free text into a structured brief (~1 s). */
export async function parseBrief(text: string, signal: AbortSignal): Promise<ParsedBrief> {
  const res = await openrouter().chat.completions.create(
    ({
      model: MODELS.fast,
      // Muse models always reason; budget for it or content comes back empty.
      max_tokens: 1200,
      temperature: 0,
      response_format: { type: "json_object" },
      reasoning: { effort: "minimal", exclude: true },
      messages: [
        { role: "system", content: BRIEF_SYSTEM },
        { role: "user", content: text.slice(0, 2000) },
      ],
    }) as ChatCompletionCreateParamsNonStreaming,
    { signal },
  );
  const raw = res.choices[0]?.message?.content ?? "{}";
  let obj: Record<string, unknown> = {};
  try {
    obj = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  } catch {
    /* fall through to defaults */
  }
  const destination = typeof obj.destination === "string" && obj.destination.trim() ? obj.destination.trim() : "";
  if (!destination) throw new Error("I couldn't tell where you want to go — try naming a city or region.");
  const date = typeof obj.start_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.start_date) ? obj.start_date : null;
  return {
    destination,
    days: clampDays(obj.days),
    style: typeof obj.style === "string" ? obj.style.trim() : "",
    startDate: date,
  };
}
