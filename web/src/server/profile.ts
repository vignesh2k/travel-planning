import "server-only";

import { type CleanProfile, cleanProfile } from "@/lib/profile";
import type { UserProfile } from "@/lib/types";

import { one } from "./db";

export async function getProfile(userId: string): Promise<UserProfile | null> {
  return one<UserProfile>("profile", userId);
}

export async function saveProfile(userId: string, raw: unknown): Promise<UserProfile> {
  const clean: CleanProfile = cleanProfile(raw);
  const saved = await one<UserProfile>("saveProfile", userId, clean.diet, clean.budget, clean.pace,
    JSON.stringify(clean.interests), clean.notes, new Date().toISOString());
  if (!saved) throw new Error("Profile save failed");
  return saved;
}
