import "server-only";

import OpenAI from "openai";

import { serverEnv } from "./env";

let client: OpenAI | null = null;

export function openrouter(): OpenAI {
  client ??= new OpenAI({
    apiKey: serverEnv().openrouterKey,
    baseURL: "https://openrouter.ai/api/v1",
    defaultHeaders: { "HTTP-Referer": "https://atlas.viggy.dev", "X-Title": "Atlas" },
    maxRetries: 1,
  });
  return client;
}
