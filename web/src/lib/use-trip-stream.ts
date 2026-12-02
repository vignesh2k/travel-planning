"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";

import { streamPlan } from "./client-api";
import { emptyLiveTrip, type LiveTrip, reducePlan } from "./plan-reducer";
import type { PlanEvent } from "./types";

type Action = PlanEvent | { type: "reset" };

function reducer(s: LiveTrip, a: Action): LiveTrip {
  if (a.type === "reset") return { ...emptyLiveTrip(), phase: "streaming", status: "Reading your brief" };
  return reducePlan(s, a);
}

/** Runs a plan stream and keeps the live trip; the URL becomes /trip/{slug} without remounting. */
export function useTripStream() {
  const [trip, dispatch] = useReducer(reducer, undefined, emptyLiveTrip);
  const ctrl = useRef<AbortController | null>(null);

  const start = useCallback(async (body: { text: string; start_date?: string }) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    dispatch({ type: "reset" });
    let finished = false;
    try {
      for await (const ev of streamPlan(body, c.signal)) {
        dispatch(ev);
        if (ev.type === "trip") window.history.replaceState(null, "", `/trip/${ev.slug}`);
        if (ev.type === "done" || ev.type === "error") finished = true;
        // The server deletes the draft on failure, so don't leave the URL pointing at it.
        if (ev.type === "error") window.history.replaceState(null, "", "/");
      }
      if (!finished && !c.signal.aborted) {
        window.history.replaceState(null, "", "/");
        dispatch({ type: "error", message: "The connection dropped before the plan finished." });
      }
    } catch (e) {
      if (!c.signal.aborted) {
        window.history.replaceState(null, "", "/");
        dispatch({ type: "error", message: e instanceof Error ? e.message : "Something went wrong." });
      }
    }
  }, []);

  const cancel = useCallback(() => ctrl.current?.abort(), []);
  useEffect(() => () => ctrl.current?.abort(), []);

  return { trip, start, cancel };
}
