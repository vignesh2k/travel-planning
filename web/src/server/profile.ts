import "server-only";

import { type CleanProfile, cleanProfile } from "@/lib/profile";
import type { UserProfile } from "@/lib/types";

import { supabaseAdmin } from "./supabase-admin";

const COLS = "diet, budget, pace, interests, notes, updated_at";

export async function getProfile(userId: string): Promise<UserProfile | null> {
  const { data, error } = await supabaseAdmin().from("user_profiles").select(COLS).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`getProfile: ${error.message}`);
  return (data as UserProfile | null) ?? null;
}

export async function saveProfile(userId: string, raw: unknown): Promise<UserProfile> {
  const clean: CleanProfile = cleanProfile(raw);
  const { data, error } = await supabaseAdmin()
    .from("user_profiles")
    .upsert({ user_id: userId, ...clean, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
    .select(COLS)
    .single();
  if (error) throw new Error(`saveProfile: ${error.message}`);
  return data as UserProfile;
}
