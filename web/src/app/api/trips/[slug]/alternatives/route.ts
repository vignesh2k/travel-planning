import type { NextRequest } from "next/server";

import type { AltEvent } from "@/lib/types";
import { streamAlternatives } from "@/server/alternatives";
import { requireUser } from "@/server/auth";
import { getTrip } from "@/server/trips";

export const maxDuration = 120;

export async function POST(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/alternatives">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 200) : "";
  if (!name) return Response.json({ error: "Which restaurant?" }, { status: 400 });

  const trip = await getTrip((await ctx.params).slug, user.id);
  if (!trip) return Response.json({ error: "Not found" }, { status: 404 });
  const rows = trip.document.restaurants;
  const restaurant = rows.find((r) => r[0]?.toLowerCase() === name.toLowerCase()) ?? [name, "", ""];
  const avoid = rows.map((r) => r[0]).filter((n) => n && n.toLowerCase() !== name.toLowerCase());

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: AltEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          /* client gone */
        }
      };
      try {
        for await (const ev of streamAlternatives({ destination: trip.destination, restaurant, avoid, style: trip.travel_style }, req.signal)) send(ev);
        send({ type: "done" });
      } catch (e) {
        if (!req.signal.aborted) send({ type: "error", message: e instanceof Error ? e.message : "Something went wrong." });
      } finally {
        try {
          controller.close();
        } catch {
          /* closed */
        }
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform" } });
}
