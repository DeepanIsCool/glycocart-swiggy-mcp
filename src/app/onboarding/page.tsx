import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUid } from "@/lib/session";
import { getProfile } from "@/lib/db";
import { BowlMark } from "@/components/bowl-mark";
import { OnboardingWizard } from "@/components/onboarding-wizard";

export const metadata: Metadata = { title: "Your details", robots: { index: false } };

export default async function OnboardingPage() {
  const uid = await getSessionUid();
  if (!uid) redirect("/");

  // Returning users edit their existing answers rather than starting blank.
  let existing = null;
  try {
    existing = await getProfile(uid);
  } catch {
    // Surfaced by the wizard's save path if the database is genuinely down.
  }

  return (
    <main className="relative min-h-dvh px-4 sm:px-8 py-8">
      <header className="max-w-2xl mx-auto flex items-center gap-2.5 mb-8 min-h-11">
        <BowlMark />
        <span className="text-xl font-semibold">GlycoCart</span>
        {existing && (
          <Link href="/profile" className="btn-ghost min-h-11 ml-auto -mr-3">
            Cancel
          </Link>
        )}
      </header>

      <OnboardingWizard initial={existing?.answers} />
    </main>
  );
}
