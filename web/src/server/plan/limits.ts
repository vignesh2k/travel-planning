// Pure planner limits (unit-tested; no server-only import).

/** Muse always reasons, so budget ~1.4k output tokens per day on top of a base. */
export function plannerMaxTokens(days: number): number {
  return Math.min(32000, Math.max(16000, 6000 + days * 1400));
}

/** A user-facing note when the model hit its token limit before covering every day. */
export function truncationWarning(finishReason: string | null | undefined, daysDone: number, daysWanted: number): string | null {
  if (finishReason !== "length" || daysDone >= daysWanted) return null;
  return `The plan ran long and stopped after day ${daysDone} of ${daysWanted}. Ask for the remaining days in the edit box.`;
}
