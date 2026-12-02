import "server-only";

import type { ChatCompletionCreateParamsStreaming } from "openai/resources/chat/completions";

import type { AltEvent } from "@/lib/types";

import { geocode } from "./geocode";
import { MODELS } from "./models";
import { createLineSplitter, parseModelLine } from "./ndjson";
import { openrouter } from "./openrouter";
import { ALTERNATIVES_SYSTEM } from "./plan/prompt";

/** Streams up to 3 alternatives to one restaurant, each geocoded as it arrives. */
export async function* streamAlternatives(
  input: { destination: string; restaurant: string[]; avoid: string[]; style: string },
  signal: AbortSignal,
): AsyncGenerator<AltEvent> {
  const [name, area, mustTry] = input.restaurant;
  const body = {
    model: MODELS.planner,
    stream: true,
    max_tokens: 6000,
    // No web search here: it added ~10 s before the first card. Speed matters more for a quick swap.
    reasoning: { effort: "low", exclude: true },
    messages: [
      { role: "system", content: ALTERNATIVES_SYSTEM },
      {
        role: "user",
        content: [
          `Trip: ${input.destination}.`,
          input.style ? `Traveller wants: ${input.style.slice(0, 400)}` : "",
          `Replace: ${name}${area ? ` (${area})` : ""}${mustTry ? ` — known for ${mustTry}` : ""}.`,
          input.avoid.length ? `Don't suggest any of: ${input.avoid.join("; ")}.` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
  } as ChatCompletionCreateParamsStreaming;

  const stream = await openrouter().chat.completions.create(body, { signal });
  const split = createLineSplitter();
  const avoid = new Set([name, ...input.avoid].map((s) => s.toLowerCase()));
  let sent = 0;

  const toEvent = async (line: string): Promise<AltEvent | null> => {
    const parsed = parseModelLine(line);
    if (parsed?.kind !== "restaurant" || sent >= 3) return null;
    const [n, a, m, why] = parsed.row;
    if (avoid.has(n.toLowerCase())) return null;
    avoid.add(n.toLowerCase());
    sent++;
    const c = await geocode(`${n}, ${a ? `${a}, ` : ""}${input.destination}`);
    return { type: "alternative", alt: { name: n, area: a, mustTry: m, why: why ?? "", lat: c?.lat ?? null, lng: c?.lng ?? null } };
  };

  for await (const chunk of stream) {
    const text = chunk.choices[0]?.delta?.content;
    if (!text) continue;
    for (const line of split(text)) {
      const ev = await toEvent(line);
      if (ev) yield ev;
    }
  }
  const tail = split.flush();
  if (tail) {
    const ev = await toEvent(tail);
    if (ev) yield ev;
  }
  if (!sent) throw new Error("Couldn't find alternatives right now.");
}
