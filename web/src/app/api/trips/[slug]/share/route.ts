import type { NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { setShare } from "@/server/trips";

async function handle(req: NextRequest, slug: string, on: boolean) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const token = await setShare(slug, user.id, on);
  if (token === undefined) return Response.json({ error: "Not found" }, { status: 404 });
  if (!token) return new Response(null, { status: 204 });
  return Response.json({ token, share_url: `${req.nextUrl.origin}/s/${token}` });
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/share">) {
  return handle(req, (await ctx.params).slug, true);
}

export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/trips/[slug]/share">) {
  return handle(req, (await ctx.params).slug, false);
}
