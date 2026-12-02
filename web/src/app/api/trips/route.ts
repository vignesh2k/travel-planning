import type { NextRequest } from "next/server";

import type { ItineraryDay, Place, PlanEvent } from "@/lib/types";
import { requireUser } from "@/server/auth";
import { buildDocument } from "@/server/plan/document";
import { parseBrief } from "@/server/plan/brief";
import { planTrip } from "@/server/plan/planner";
import { quickBrief } from "@/server/plan/quick-brief";
import { retryOnce } from "@/server/trip-helpers";
import { deleteDraftById, finalizeTrip, insertDraft, listTrips, profileAddendum } from "@/server/trips";

export const maxDuration = 300;

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  return Response.json(await listTrips(user.id));
}

export async function POST(request: NextRequest) {
  const user = await requireUser();
  if (user instanceof Response) return user;

  const body = (await request.json().catch(() => null)) as { text?: unknown; start_date?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 2000) : "";
  if (text.length < 3) return Response.json({ error: "Tell me where you want to go." }, { status: 400 });
  const startDate = typeof body?.start_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.start_date) ? body.start_date : null;

  // Stop a little before Vercel's maxDuration so the client gets a real error, not a cut connection.
  const deadline = AbortSignal.timeout((maxDuration - 20) * 1000);
  const signal = AbortSignal.any([request.signal, deadline]);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: PlanEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          /* client went away */
        }
      };
      let draftId: string | null = null;
      try {
        send({ type: "status", message: "Reading your brief" });
        const quick = quickBrief(text);
        const [brief, profile] = await Promise.all([
          parseBrief(text, signal).catch((e) => {
            if (quick.destination) return null; // regex already has enough to start
            throw e;
          }),
          profileAddendum(user.id).catch(() => ""),
        ]);
        const destination = brief?.destination ?? quick.destination!;
        const days = quick.days ?? brief?.days ?? 4;
        const style = brief?.style ?? text;
        const draft = await insertDraft(user.id, { destination, days, style, startDate: startDate ?? brief?.startDate ?? null });
        draftId = draft.id;
        send({ type: "trip", slug: draft.slug, destination, days, start_date: startDate ?? brief?.startDate ?? null });

        const itinerary = new Map<number, ItineraryDay>();
        const places: Place[] = [];
        let restaurants: string[][] = [];
        for await (const ev of planTrip({ destination, days, style, profile }, signal)) {
          if (ev.type === "day") itinerary.set(ev.day.number, ev.day);
          else if (ev.type === "place") places.push(ev.place);
          else if (ev.type === "restaurants") restaurants = ev.rows;
          send(ev);
        }
        const doc = buildDocument({ days: [...itinerary.values()], places, restaurants });
        await retryOnce(() => finalizeTrip(draft.id, doc));
        send({ type: "done", slug: draft.slug });
      } catch (e) {
        if (draftId) await deleteDraftById(draftId).catch(() => {});
        if (deadline.aborted) {
          send({ type: "error", message: "This plan took too long. Try fewer days or a simpler brief." });
        } else if (!request.signal.aborted) {
          console.error("[POST /api/trips]", e);
          send({ type: "error", message: e instanceof Error ? e.message : "Something went wrong." });
        }
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
