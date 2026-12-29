import { redirect } from "next/navigation";
import { BrandIcon } from "@/components/BrandMark";
import { requireUser } from "@/server/auth";
import { GoogleButton } from "./GoogleButton";

export default async function SignInPage() {
  if (!((await requireUser()) instanceof Response)) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-paper-cream)] px-6">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        <BrandIcon className="h-12 w-12" />
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink-900">Atlas</h1>
          <p className="mt-2 text-sm leading-6 text-ink-500">Sign in to start planning your next journey.</p>
        </div>
        <GoogleButton />
      </div>
    </main>
  );
}
