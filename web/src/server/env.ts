export interface ServerEnv {
  openrouterKey: string;
  googleMapsKey: string;
  supabaseUrl: string;
  serviceRoleKey: string;
}

const KEYS = {
  openrouterKey: "OPENROUTER_API_KEY",
  googleMapsKey: "GOOGLE_MAPS_API_KEY",
  supabaseUrl: "NEXT_PUBLIC_SUPABASE_URL",
  serviceRoleKey: "SUPABASE_SERVICE_ROLE_KEY",
} as const;

/** Pure reader so it can be unit-tested without process.env. */
export function readServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const out = {} as ServerEnv;
  for (const [field, name] of Object.entries(KEYS) as [keyof ServerEnv, string][]) {
    const value = source[name];
    if (!value) throw new Error(`Missing server env var ${name}`);
    out[field] = value;
  }
  return out;
}

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  cached ??= readServerEnv(process.env);
  return cached;
}
