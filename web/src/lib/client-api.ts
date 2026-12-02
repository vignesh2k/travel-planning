import type { AltEvent, PlanEvent, ShareOut, TripDocument } from "./types";

async function fail(res: Response): Promise<never> {
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new Error(data?.error ?? `Request failed (${res.status})`);
}

async function* ndjson<T>(url: string, body: unknown, signal: AbortSignal): AsyncGenerator<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) await fail(res);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as T;
  }
  if (buffer.trim()) yield JSON.parse(buffer) as T;
}

/** POST /api/trips and yield each NDJSON event as it arrives. */
export function streamPlan(body: { text: string; start_date?: string }, signal: AbortSignal): AsyncGenerator<PlanEvent> {
  return ndjson<PlanEvent>("/api/trips", body, signal);
}

export function streamAlternatives(slug: string, name: string, signal: AbortSignal): AsyncGenerator<AltEvent> {
  return ndjson<AltEvent>(`/api/trips/${slug}/alternatives`, { name }, signal);
}

export async function swapRestaurant(slug: string, from: string, to: string[]): Promise<string[][]> {
  const res = await fetch(`/api/trips/${slug}/restaurants`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from, to }),
  });
  if (!res.ok) await fail(res);
  return (await res.json()).restaurants;
}

export async function refine(slug: string, instruction: string, signal?: AbortSignal): Promise<{ document: TripDocument; summary: string }> {
  const res = await fetch(`/api/trips/${slug}/refine`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instruction }),
    signal,
  });
  if (!res.ok) await fail(res);
  return res.json();
}

export async function saveTrip(slug: string): Promise<void> {
  const res = await fetch(`/api/trips/${slug}/save`, { method: "POST" });
  if (!res.ok) await fail(res);
}

export async function deleteTrip(slug: string): Promise<void> {
  const res = await fetch(`/api/trips/${slug}`, { method: "DELETE" });
  if (!res.ok) await fail(res);
}

export async function share(slug: string, on: boolean): Promise<ShareOut | null> {
  const res = await fetch(`/api/trips/${slug}/share`, { method: on ? "POST" : "DELETE" });
  if (!res.ok) await fail(res);
  return on ? res.json() : null;
}

export async function setTripStartDate(slug: string, startDate: string | null): Promise<void> {
  const res = await fetch(`/api/trips/${slug}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ start_date: startDate }),
  });
  if (!res.ok) await fail(res);
}
