import "server-only";

import type { ChatCompletionCreateParamsStreaming } from "openai/resources/chat/completions";

import type { PlanEvent, Place } from "@/lib/types";

import { geocode } from "../geocode";
import { MODELS } from "../models";
import { createLineSplitter, parseModelLine } from "../ndjson";
import { openrouter } from "../openrouter";
import { plannerMaxTokens, truncationWarning } from "./limits";
import { PLANNER_SYSTEM, plannerUserPrompt } from "./prompt";

export interface PlanInput {
  destination: string;
  days: number;
  style: string;
  profile?: string;
}

const MAX_PLACES = 14;
const GEOCODE_CONCURRENCY = 6;

function limiter(max: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((r) => waiting.push(r));
    active++;
    try {
      return await fn();
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}

/**
 * Streams a plan from Muse Spark (with OpenRouter web search). Days and
 * statuses are yielded the moment their line arrives; places are yielded
 * once geocoded (concurrently, so the model stream never waits on Google).
 */
export async function* planTrip(input: PlanInput, signal: AbortSignal): AsyncGenerator<PlanEvent> {
  const queue: PlanEvent[] = [];
  let wake: (() => void) | null = null;
  let finished = false;
  let failure: unknown = null;
  const push = (e: PlanEvent) => {
    queue.push(e);
    wake?.();
    wake = null;
  };

  const run = async () => {
    const body = {
      model: MODELS.planner,
      stream: true,
      // Reasoning is mandatory on Muse; leave room for it plus a long itinerary.
      max_tokens: plannerMaxTokens(input.days),
      temperature: 0.6,
      messages: [
        { role: "system", content: PLANNER_SYSTEM },
        { role: "user", content: plannerUserPrompt(input) },
      ],
      // OpenRouter extensions: live web search; lowest reasoning that keeps quality.
      plugins: [{ id: "web", max_results: 5 }],
      reasoning: { effort: "low", exclude: true },
    } as ChatCompletionCreateParamsStreaming;

    const stream = await openrouter().chat.completions.create(body, { signal });
    const split = createLineSplitter();
    const seen = new Set<string>();
    const restaurants: string[][] = [];
    const geocodes: Promise<void>[] = [];
    const limit = limiter(GEOCODE_CONCURRENCY);
    let dayCount = 0;

    const handle = (line: string) => {
      const parsed = parseModelLine(line);
      if (!parsed) return;
      if (parsed.kind === "status") push({ type: "status", message: parsed.message });
      else if (parsed.kind === "day") {
        dayCount++;
        push({ type: "day", day: parsed.day });
      } else if (parsed.kind === "restaurant") restaurants.push(parsed.row);
      else if (parsed.kind === "place") {
        const key = parsed.place.name.toLowerCase();
        if (seen.has(key) || seen.size >= MAX_PLACES) return;
        seen.add(key);
        const place: Place = parsed.place;
        geocodes.push(
          limit(() => geocode(place.name)).then((c) => push({ type: "place", place: { ...place, lat: c?.lat ?? null, lng: c?.lng ?? null } })),
        );
      }
    };

    let finishReason: string | null = null;
    for await (const chunk of stream) {
      finishReason = chunk.choices[0]?.finish_reason ?? finishReason;
      const text = chunk.choices[0]?.delta?.content;
      if (text) for (const line of split(text)) handle(line);
    }
    const tail = split.flush();
    if (tail) handle(tail);
    await Promise.all(geocodes);
    if (restaurants.length) push({ type: "restaurants", rows: restaurants });
    if (!dayCount) throw new Error("The planner didn't return an itinerary. Please try again.");
    const warning = truncationWarning(finishReason, dayCount, input.days);
    if (warning) push({ type: "warning", message: warning });
  };

  void run()
    .catch((e) => {
      failure = e;
    })
    .finally(() => {
      finished = true;
      wake?.();
    });

  while (true) {
    if (queue.length) {
      yield queue.shift()!;
      continue;
    }
    if (finished) break;
    await new Promise<void>((r) => {
      wake = r;
    });
  }
  if (failure) throw failure;
}
