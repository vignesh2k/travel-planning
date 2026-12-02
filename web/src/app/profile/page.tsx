import { redirect } from "next/navigation";

import { NotFound } from "@/components/NotFound";
import { ProfileForm } from "@/components/ProfileForm";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/profile";

export const metadata = { title: "Preferences — Atlas" };

export default async function ProfilePage() {
  const user = await requireUser();
  if (user instanceof Response) {
    if (user.status === 401) redirect("/auth/signin");
    return <NotFound title="Not on the list" body="This account isn't on the Atlas guest list yet." />;
  }
  return <ProfileForm initial={await getProfile(user.id).catch(() => null)} email={user.email} />;
}
