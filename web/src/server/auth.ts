import "server-only";

import { createClient } from "@/lib/supabase/server";

import { supabaseAdmin } from "./supabase-admin";

export interface AppUser {
  id: string;
  email: string;
}

/** Signed-in AND on the allowlist. Returns the user, or the error response to send. */
export async function requireUser(): Promise<AppUser | Response> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return Response.json({ error: "Not signed in" }, { status: 401 });

  const { data, error } = await supabaseAdmin()
    .from("allowed_emails")
    .select("email")
    .eq("email", user.email)
    .maybeSingle();
  if (error) return Response.json({ error: "Auth check failed" }, { status: 500 });
  if (!data) return Response.json({ error: "Not on the allowlist" }, { status: 403 });
  return { id: user.id, email: user.email };
}
