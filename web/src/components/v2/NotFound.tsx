import Link from "next/link";

import { BrandIcon } from "@/components/BrandMark";

export function NotFound({ title, body }: { title: string; body: string }) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-cream-50 px-6 text-center">
      <BrandIcon className="h-12 w-12" />
      <div>
        <h1 className="font-serif text-4xl text-ink-900">{title}</h1>
        <p className="mt-2 max-w-sm text-sm leading-6 text-ink-500">{body}</p>
      </div>
      <Link href="/" className="rounded-full bg-ink-900 px-5 py-2 text-sm font-semibold text-white">
        Back to Atlas
      </Link>
    </main>
  );
}
