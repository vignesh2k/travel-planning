import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { one, query } from "./db";

export interface AppUser {
  id: string;
  email: string;
}

const cookie = "__Host-atlas-session";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function requireUser(): Promise<AppUser | Response> {
  const token = (await cookies()).get(cookie)?.value;
  const user = token && await one<AppUser>("session", hash(token));
  return user || Response.json({ error: "Not signed in" }, { status: 401 });
}

export async function signIn(sub: string, email: string) {
  const token = randomBytes(32).toString("base64url");
  await query("register", crypto.randomUUID(), sub, email);
  if (!await one("login", hash(token), sub, email)) return false;
  (await cookies()).set(cookie, token, {
    secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86400,
  });
  return true;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  if (token) await query("logout", hash(token));
  jar.set(cookie, "", { secure: true, httpOnly: true, path: "/", maxAge: 0 });
}

// Next may construct request.url with an internal host behind a proxy.
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin === "https://atlas.viggy.dev") return true;
  if (process.env.VERCEL || !origin) return false;
  return /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) &&
    origin === "http://" + request.headers.get("host");
}
