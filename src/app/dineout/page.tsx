import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUid } from "@/lib/session";
import { getProfile } from "@/lib/db";
import { AppNav } from "@/components/app-nav";
import { DineoutView } from "@/components/dineout-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Eating out", robots: { index: false } };

export default async function DineoutPage() {
  const uid = await getSessionUid();
  if (!uid) redirect("/");
  const profile = await getProfile(uid);
  if (!profile) redirect("/onboarding");

  return (
    <>
      <AppNav />
      <main id="main" className="app-scroll px-4 sm:px-8 pt-8">
        <div className="max-w-2xl mx-auto">
          <div className="mb-6">
            <h1 className="display text-4xl">Eating out</h1>
            <p className="text-ink-muted text-sm mt-1">
              Places on Swiggy Dineout, with the typical dishes of each cuisine that suit you.
              Dineout publishes no menus, so this goes by the cuisine, not the kitchen.
            </p>
          </div>
          <DineoutView addressLabel={profile.defaultAddressLabel} />
        </div>
      </main>
    </>
  );
}
