import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { serverEnv } from "./env";

let admin: SupabaseClient | null = null;

/** Service-role client. Bypasses RLS — every caller must scope by user id. */
export function supabaseAdmin(): SupabaseClient {
  const env = serverEnv();
  admin ??= createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
