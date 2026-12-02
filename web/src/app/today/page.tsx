import { redirect } from "next/navigation";

import { NotFound } from "@/components/NotFound";
import { TodayClient } from "@/components/TodayClient";
import { requireUser } from "@/server/auth";
import { listTrips } from "@/server/trips";

export const metadata = { title: "Today — Atlas" };

export default async function TodayPage() {
  const user = await requireUser();
  if (user instanceof Response) {
    if (user.status === 401) redirect("/auth/signin");
    return <NotFound title="Not on the list" body="This account isn't on the Atlas guest list yet." />;
  }
  return <TodayClient trips={await listTrips(user.id).catch(() => [])} />;
}
