import type { NextRequest } from "next/server";

import {
  dayLabels,
  type GuideCosts,
  type GuideDay,
  type GuideEvent,
  guideFilename,
  type GuidePlan,
  guideSubtitle,
  mapWithLimit,
  parseGuideRequest,
} from "@/lib/guide-options";
import { requireUser } from "@/server/auth";
import { estimateGuideCosts, fallbackGuideDay, generateGuideDay } from "@/server/guide/plan";
import { renderGuidePdf } from "@/server/guide/render";
import { getTrip } from "@/server/trips";

export const runtime = "nodejs";
export const maxDuration = 300;

const DAY_CONCURRENCY = 4;

/**
 * Build a printable guide: one LLM call per day (≤4 in flight) plus an optional cost estimate, then
 * react-pdf lays it out. Streams NDJSON stage events; the finished PDF arrives base64-encoded in the
 * final `done` line (a 5-10 day guide is ~70-200KB, so no separate download URL/cache is needed).
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/guide">) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const trip = await getTrip((await ctx.params).slug, user.id);
  if (!trip) return Response.json({ error: "Not found" }, { status: 404 });

  const { sections, style } = parseGuideRequest(await req.json().catch(() => null), trip.is_owner);
  const signal = req.signal;
  const itinerary = trip.document.itinerary;
  const total = Math.max(1, itinerary.length || trip.days);
  const labels = dayLabels(total, trip.start_date);
  const hotels = trip.document.neighborhoods.flatMap((n) => n.hotels.map((h) => h.name.trim())).filter(Boolean).slice(0, 4);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: GuideEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          /* client went away */
        }
      };
      const t0 = Date.now();
      try {
        // Announce every stage up front so the dialog can lay out all rows immediately.
        for (let n = 1; n <= total; n++) send({ type: "stage", key: `day_${n}`, label: labels[n - 1], status: "pending" });
        if (sections.costs) send({ type: "stage", key: "costs", label: "Estimating costs", status: "pending" });
        send({ type: "stage", key: "compile", label: "Typesetting the PDF", status: "pending" });

        const costsJob: Promise<GuideCosts | null> = sections.costs
          ? (async () => {
              send({ type: "stage", key: "costs", label: "Estimating costs", status: "running" });
              try {
                const c = await estimateGuideCosts(
                  { destination: trip.destination, days: total, style: trip.travel_style, hotels, dayTitles: itinerary.map((d) => d.title) },
                  signal,
                );
                send({ type: "stage", key: "costs", label: "Estimating costs", status: c ? "done" : "error", detail: c ? undefined : "Skipped: no usable estimate" });
                return c;
              } catch (e) {
                if (signal.aborted) throw e;
                send({ type: "stage", key: "costs", label: "Estimating costs", status: "error", detail: "Skipped: estimate failed" });
                return null;
              }
            })()
          : Promise.resolve(null);

        const days: GuideDay[] = await mapWithLimit(
          Array.from({ length: total }, (_, i) => i + 1),
          DAY_CONCURRENCY,
          async (n) => {
            const key = `day_${n}`;
            const label = labels[n - 1];
            const saved = itinerary.find((d) => d.number === n) ?? itinerary[n - 1];
            send({ type: "stage", key, label, status: "running" });
            const started = Date.now();
            try {
              const day = await generateGuideDay(
                { destination: trip.destination, totalDays: total, style: trip.travel_style, label, day: saved, number: n, sections },
                signal,
              );
              console.log(`[guide] ${trip.slug} day ${n} ${Date.now() - started}ms`);
              send({ type: "stage", key, label, status: "done", detail: day.title });
              return day;
            } catch (e) {
              if (signal.aborted) throw e;
              console.error(`[guide] day ${n} failed`, e);
              send({ type: "stage", key, label, status: "error", detail: "Used your saved plan for this day" });
              return fallbackGuideDay(n, label, saved);
            }
          },
        );
        const costs = await costsJob;

        send({ type: "stage", key: "compile", label: "Typesetting the PDF", status: "running" });
        const plan: GuidePlan = {
          destination: trip.destination,
          subtitle: guideSubtitle(total, trip.start_date),
          style: trip.travel_style,
          hotels,
          days,
          costs,
          sections,
        };
        const pdf = await renderGuidePdf(plan, style);
        send({ type: "stage", key: "compile", label: "Typesetting the PDF", status: "done", detail: `${Math.round(pdf.length / 1024)} KB` });
        console.log(`[guide] ${trip.slug} ${total} days, ${style}, ${Date.now() - t0}ms total`);
        send({ type: "done", filename: guideFilename(trip.destination), pdf_base64: pdf.toString("base64") });
      } catch (e) {
        if (!signal.aborted) {
          console.error("[POST /api/trips/[slug]/guide]", e);
          send({ type: "error", message: e instanceof Error ? e.message : "Couldn't build the guide." });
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
