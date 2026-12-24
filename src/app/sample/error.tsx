"use client";

import Link from "next/link";
import { forgetRun } from "@/lib/sample/storage";

/** The sample has no database or account to blame, so it doesn't share the app's error screen. */
export default function SampleError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-5 py-10">
      <h1 className="display text-3xl">The sample stopped</h1>
      <p className="mt-3 text-base text-ink-soft">
        Something in this page went wrong. Nothing was ordered and nothing was sent anywhere. Starting over clears the
        sample chat and cart.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => {
            forgetRun();
            reset();
          }}
          className="btn-primary"
        >
          Start over
        </button>
        <Link href="/" className="btn-line">
          Back to the front page
        </Link>
      </div>
    </main>
  );
}
