import { requireUser } from "@/server/auth";
import { getProfile, saveProfile } from "@/server/profile";

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  return Response.json(await getProfile(user.id));
}

export async function PUT(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "Bad profile" }, { status: 400 });
  return Response.json(await saveProfile(user.id, body));
}
