import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUid } from "@/lib/session";
import { getProfile } from "@/lib/db";
import { AppNav } from "@/components/app-nav";
import { SettingsScreen } from "@/components/settings-screen";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage() {
  const uid = await getSessionUid();
  if (!uid) redirect("/");

  const profile = await getProfile(uid);
  if (!profile) redirect("/onboarding");

  return (
    <>
      <AppNav />
      <SettingsScreen addressId={profile.defaultAddressId} addressLabel={profile.defaultAddressLabel} />
    </>
  );
}
