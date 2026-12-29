import { sameOrigin, signOut } from "@/server/auth";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  await signOut();
  return new Response(null, { status: 204 });
}
