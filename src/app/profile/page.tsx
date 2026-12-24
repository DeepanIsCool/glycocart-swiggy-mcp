import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUid } from "@/lib/session";
import { getProfile } from "@/lib/db";
import { AppNav } from "@/components/app-nav";
import { ProfileView } from "@/components/profile-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profile", robots: { index: false } };

export default async function ProfilePage() {
  const uid = await getSessionUid();
  if (!uid) redirect("/");

  const profile = await getProfile(uid);
  if (!profile) redirect("/onboarding");

  return (
    <>
      <AppNav />
      <main id="main" className="app-scroll px-4 pt-8 sm:px-8">
        <div className="mx-auto max-w-2xl">
          <ProfileView profile={profile} />
        </div>
      </main>
    </>
  );
}
