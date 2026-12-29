import { createRemoteJWKSet, jwtVerify } from "jose";
import { GOOGLE_CLIENT_ID } from "@/lib/google-client";
import { sameOrigin, signIn } from "@/server/auth";

const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export async function POST(request: Request) {
  if (!sameOrigin(request) ||
      request.headers.get("content-type") !== "application/json") {
    return new Response(null, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const invalid = new Response(null, { status: 401 });
  if (typeof body?.credential !== "string") return invalid;
  const verified = await jwtVerify(body.credential, keys, {
    algorithms: ["RS256"],
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: GOOGLE_CLIENT_ID,
    requiredClaims: ["exp", "iat", "sub"],
    maxTokenAge: "10 minutes",
  }).catch(() => null);
  const claims = verified?.payload;
  if (!claims?.sub || claims.email_verified !== true || typeof claims.email !== "string") return invalid;
  return new Response(null, { status: await signIn(claims.sub, claims.email) ? 204 : 403 });
}
