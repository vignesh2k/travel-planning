import "server-only";

import type { PublicTrip, TripDocument, TripFull, TripSummary } from "@/lib/types";

import { normalizeDocument } from "./plan/document";
import { supabaseAdmin } from "./supabase-admin";
import { centroid, draftSweepCutoff, makeSlug } from "./trip-helpers";

const SUMMARY_COLS = "id, slug, destination, days, start_date, centroid_lat, centroid_lng, created_at";
const FULL_COLS = `${SUMMARY_COLS}, user_id, travel_style, airport_entry, airport_exit, document, share_token, is_saved`;

const db = () => supabaseAdmin().from("trips");

export type TripView = TripFull & { is_owner: boolean };

export async function listTrips(userId: string): Promise<TripSummary[]> {
  const { data, error } = await db()
    .select(SUMMARY_COLS)
    .eq("user_id", userId)
    .eq("is_saved", true)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`listTrips: ${error.message}`);
  return data as TripSummary[];
}

/** Any allowlisted user may view a trip (as before); only the owner may change it. */
export async function getTrip(slug: string, userId: string): Promise<TripView | null> {
  const { data, error } = await db().select(FULL_COLS).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`getTrip: ${error.message}`);
  if (!data) return null;
  const { user_id, ...row } = data as TripFull & { user_id: string };
  return { ...row, document: normalizeDocument(row.document), is_owner: user_id === userId };
}

async function ownedTripId(slug: string, userId: string): Promise<string | null> {
  const { data } = await db().select("id").eq("slug", slug).eq("user_id", userId).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}

export async function insertDraft(
  userId: string,
  meta: { destination: string; days: number; style: string; startDate: string | null },
): Promise<{ id: string; slug: string }> {
  // Sweep old unsaved, unshared drafts — but never one that may still be generating in another tab.
  await db()
    .delete()
    .eq("user_id", userId)
    .eq("is_saved", false)
    .is("share_token", null)
    .lt("created_at", draftSweepCutoff());
  const slug = makeSlug(meta.destination, meta.days);
  const { data, error } = await db()
    .insert({
      slug,
      user_id: userId,
      destination: meta.destination,
      days: meta.days,
      travel_style: meta.style,
      start_date: meta.startDate,
      document: normalizeDocument({}),
      places: [],
      is_saved: false,
    })
    .select("id, slug")
    .single();
  if (error) throw new Error(`insertDraft: ${error.message}`);
  return data as { id: string; slug: string };
}

export async function finalizeTrip(id: string, doc: TripDocument): Promise<void> {
  const c = centroid(doc.places);
  const { data, error } = await db()
    .update({ document: doc, days: doc.itinerary.length || undefined, centroid_lat: c.lat, centroid_lng: c.lng, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) throw new Error(`finalizeTrip: ${error.message}`);
  if (!data?.length) throw new Error("This plan was replaced by a newer one. Please try again.");
}

export async function deleteDraftById(id: string): Promise<void> {
  await db().delete().eq("id", id).eq("is_saved", false);
}

export async function updateDocument(slug: string, userId: string, doc: TripDocument): Promise<boolean> {
  const c = centroid(doc.places);
  const { data, error } = await db()
    .update({ document: doc, centroid_lat: c.lat, centroid_lng: c.lng, updated_at: new Date().toISOString() })
    .eq("slug", slug)
    .eq("user_id", userId)
    .select("id");
  if (error) throw new Error(`updateDocument: ${error.message}`);
  return (data?.length ?? 0) > 0;
}

export async function saveTrip(slug: string, userId: string): Promise<boolean> {
  const { data, error } = await db().update({ is_saved: true }).eq("slug", slug).eq("user_id", userId).select("id");
  if (error) throw new Error(`saveTrip: ${error.message}`);
  return (data?.length ?? 0) > 0;
}

export async function deleteTrip(slug: string, userId: string): Promise<boolean> {
  const { data, error } = await db().delete().eq("slug", slug).eq("user_id", userId).select("id");
  if (error) throw new Error(`deleteTrip: ${error.message}`);
  return (data?.length ?? 0) > 0;
}

/** Turn sharing on (returns token, reusing an existing one) or off (returns null). Undefined = not your trip. */
export async function setShare(slug: string, userId: string, on: boolean): Promise<string | null | undefined> {
  const id = await ownedTripId(slug, userId);
  if (!id) return undefined;
  if (!on) {
    await db().update({ share_token: null }).eq("id", id);
    return null;
  }
  const { data: existing } = await db().select("share_token").eq("id", id).single();
  const current = (existing as { share_token: string | null } | null)?.share_token;
  if (current) return current;
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");
  const { error } = await db().update({ share_token: token }).eq("id", id);
  if (error) throw new Error(`setShare: ${error.message}`);
  return token;
}

export async function getPublicTrip(token: string): Promise<PublicTrip | null> {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) return null;
  const { data, error } = await db()
    .select("slug, destination, days, start_date, document, created_at")
    .eq("share_token", token)
    .maybeSingle();
  if (error || !data) return null;
  return { ...(data as PublicTrip), document: normalizeDocument((data as PublicTrip).document) };
}

export async function profileAddendum(userId: string): Promise<string> {
  const { data } = await supabaseAdmin()
    .from("user_profiles")
    .select("diet, budget, pace, interests, notes")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return "";
  const p = data as { diet: string | null; budget: string | null; pace: string | null; interests: string[] | null; notes: string | null };
  return [
    p.diet,
    p.budget && `${p.budget} budget`,
    p.pace && `${p.pace} pace`,
    p.interests?.length ? `Interests: ${p.interests.join(", ")}` : "",
    p.notes,
  ]
    .filter(Boolean)
    .join(". ");
}
