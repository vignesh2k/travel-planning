import "server-only";

import type { PublicTrip, TripDocument, TripFull, TripSummary } from "@/lib/types";

import { profileSummary } from "@/lib/profile";

import { normalizeDocument } from "./plan/document";
import { getProfile } from "./profile";
import { one, query } from "./db";
import { centroid, forViewer, makeSlug } from "./trip-helpers";

export type TripView = TripFull & { is_owner: boolean };

export async function listTrips(userId: string): Promise<TripSummary[]> {
  return query<TripSummary>("list", userId);
}

/** Any allowlisted user may view a trip (as before); only the owner may change it. */
export async function getTrip(slug: string, userId: string): Promise<TripView | null> {
  const data = await one<TripFull & { user_id: string }>("trip", slug);
  if (!data) return null;
  const { user_id, ...row } = data as TripFull & { user_id: string };
  return forViewer({ ...row, document: normalizeDocument(row.document), is_owner: user_id === userId });
}

export async function insertDraft(
  userId: string,
  meta: { destination: string; days: number; style: string; startDate: string | null },
): Promise<{ id: string; slug: string }> {
  const id = crypto.randomUUID();
  const slug = makeSlug(meta.destination, meta.days);
  await query("draft", id, slug, userId, meta.destination, meta.days, meta.style, meta.startDate,
    JSON.stringify(normalizeDocument({})), new Date().toISOString());
  return { id, slug };
}

export async function finalizeTrip(id: string, doc: TripDocument): Promise<void> {
  const c = centroid(doc.places);
  const data = await query("finalize", JSON.stringify(doc), doc.itinerary.length || null, c.lat, c.lng, new Date().toISOString(), id);
  if (!data?.length) throw new Error("This plan was replaced by a newer one. Please try again.");
}

export async function deleteDraftById(id: string): Promise<void> {
  await query("discard", id);
}

export async function updateDocument(slug: string, userId: string, doc: TripDocument): Promise<boolean> {
  const c = centroid(doc.places);
  return Boolean(await one("update", JSON.stringify(doc), c.lat, c.lng, new Date().toISOString(), slug, userId));
}

export async function saveTrip(slug: string, userId: string): Promise<boolean> {
  return Boolean(await one("save", slug, userId));
}

export async function deleteTrip(slug: string, userId: string): Promise<boolean> {
  return Boolean(await one("remove", slug, userId));
}

/** Turn sharing on (returns token, reusing an existing one) or off (returns null). Undefined = not your trip. */
export async function setShare(slug: string, userId: string, on: boolean): Promise<string | null | undefined> {
  const token = on ? Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url") : null;
  return (await one<{ share_token: string | null }>("share", token, slug, userId))?.share_token;
}

export async function getPublicTrip(token: string): Promise<PublicTrip | null> {
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) return null;
  const data = await one<PublicTrip>("publicTrip", token);
  if (!data) return null;
  return { ...(data as PublicTrip), document: normalizeDocument((data as PublicTrip).document) };
}

export async function profileAddendum(userId: string): Promise<string> {
  return profileSummary(await getProfile(userId));
}

export async function setStartDate(slug: string, userId: string, startDate: string | null): Promise<boolean> {
  return Boolean(await one("date", startDate, new Date().toISOString(), slug, userId));
}
