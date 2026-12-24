import type { Metadata } from "next";
import Link from "next/link";
import { BowlMark } from "@/components/bowl-mark";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-5 py-10">
      <BowlMark className="h-14 w-16" />
      <h1 className="display mt-5 text-3xl">There is no page at this address</h1>
      <p className="mt-3 text-base text-ink-soft">The link may be old, or a letter may be missing from it.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Link href="/" className="btn-primary">
          Go to the front page
        </Link>
        <Link href="/sample?ask=lunch" className="btn-line">
          Watch a sample run
        </Link>
      </div>
    </main>
  );
}
