import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUid } from "@/lib/session";
import { getProfile } from "@/lib/db";
import { AppNav } from "@/components/app-nav";
import { CartView } from "@/components/cart-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cart", robots: { index: false } };

export default async function CartPage() {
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
            <h1 className="display text-4xl">Cart</h1>
          </div>
          <CartView addressLabel={profile.defaultAddressLabel ?? null} />
        </div>
      </main>
    </>
  );
}
