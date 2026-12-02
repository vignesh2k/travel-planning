import { redirect } from "next/navigation";

import { HomeClient } from "@/components/HomeClient";
import { NotFound } from "@/components/NotFound";
import { initialDesktop } from "@/lib/server-device";
import { requireUser } from "@/server/auth";
import { listTrips } from "@/server/trips";

export default async function Home() {
  const user = await requireUser();
  if (user instanceof Response) {
    if (user.status === 401) redirect("/auth/signin");
    return <NotFound title="Not on the list" body="This account isn't on the Atlas guest list yet. Ask the owner to add you." />;
  }
  const trips = await listTrips(user.id).catch(() => []);
  return <HomeClient trips={trips} email={user.email} initialDesktop={await initialDesktop()} />;
}
