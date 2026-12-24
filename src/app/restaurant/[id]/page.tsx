import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUid } from "@/lib/session";
import { getProfile } from "@/lib/db";
import { getSwiggyClient, closeClients } from "@/lib/swiggy-mcp-client";
import { RecoverIfExpired } from "@/components/session-recovery";
import { isVegan, wantsVegOnly } from "@/lib/preferences";
import { buildSwiggyTools } from "@/lib/swiggy-tools";
import { AppNav } from "@/components/app-nav";
import { RestaurantMenu } from "@/components/restaurant-menu";
import { RestaurantHeader } from "@/components/restaurant-card";
import { BackButton } from "./back-button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Menu", robots: { index: false } };

/** What the person can do about a failed load: fix a setting, or retry. */
type LoadError = { message: string; fix: "settings" | "retry" | "reconnect" };

export default async function RestaurantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const uid = await getSessionUid();
  if (!uid) redirect("/");
  const profile = await getProfile(uid);
  if (!profile) redirect("/onboarding");

  let menu: any = null;
  let error: LoadError | null = null;

  if (!profile.defaultAddressId) {
    error = {
      message: "Pick a delivery address in Settings. A menu depends on where it's delivering.",
      fix: "settings"
    };
  } else {
    const client = await getSwiggyClient();
    if (!client) {
      error = { message: "Your Swiggy session has expired.", fix: "reconnect" };
    } else {
      try {
        menu = await buildSwiggyTools(client, profile).get_restaurant_menu.execute(
          { addressId: profile.defaultAddressId, restaurantId: id, page: 1, pageSize: 8 },
          { toolCallId: "page", messages: [] } as any
        );
        if (menu?.success === false) {
          error = { message: menu.error?.message ?? "Swiggy couldn't return this menu.", fix: "retry" };
          menu = null;
        }
      } catch {
        error = { message: "Couldn't load this menu from Swiggy.", fix: "retry" };
      } finally {
        await closeClients(client);
      }
    }
  }

  const r = menu?.restaurant;
  const closed = r?.is_open === false;

  return (
    <>
      <AppNav />
      <main id="main" className="app-scroll">
        <header className="app-bar">
          <BackButton />
          <span className="flex-1 min-w-0 truncate text-center text-sm font-semibold">
            {r?.name ?? "Menu"}
          </span>
          {/* Balances the back button so the title stays centred. */}
          <span className="size-11 shrink-0" aria-hidden />
        </header>

        <div className="px-4 sm:px-8 pt-6">
          <div className="max-w-2xl mx-auto">
            {error && (
              <RecoverIfExpired expired={error.fix === "reconnect"}>
              <div className="plate p-5" role="alert">
                <p className="font-semibold mb-1">This menu didn&apos;t load</p>
                <p className="text-sm text-ink-muted">{error.message}</p>
                <div className="flex flex-wrap gap-2 mt-4">
                  {error.fix === "reconnect" ? (
                    <a href="/api/auth/swiggy/login" className="btn-primary">
                      Reconnect Swiggy
                    </a>
                  ) : error.fix === "settings" ? (
                    <Link href="/settings" className="btn-primary">
                      Open Settings
                    </Link>
                  ) : (
                    // A plain anchor, not <Link>: a full request re-runs the
                    // server fetch, where a client navigation to the same URL
                    // may reuse what just failed.
                    <a href={`/restaurant/${encodeURIComponent(id)}`} className="btn-primary">
                      Try again
                    </a>
                  )}
                  <Link
                    href="/chat"
                    className="btn-line"
                  >
                    Back to chat
                  </Link>
                </div>
              </div>
              </RecoverIfExpired>
            )}

            {r && <RestaurantHeader r={r} />}

            {closed && (
              <p className="plate mt-4 px-4 py-3 text-sm text-rust">
                Closed on Swiggy right now. The menu and its estimates are here to read, but it
                won&apos;t deliver until it reopens.
              </p>
            )}

            {menu && (
              <p className="text-xs text-ink-muted mt-4 mb-5">
                Fits are estimates from dish names matched against Indian food composition tables.
                Swiggy publishes no per-dish nutrition, so a dish we can&apos;t recognise is marked
                as not scored rather than guessed at.
              </p>
            )}

            {menu && (
              <RestaurantMenu
                restaurantId={id}
                initial={menu.categories ?? []}
                hasMore={Boolean(menu.has_more)}
                totalCategories={typeof menu.total_categories === "number" ? menu.total_categories : undefined}
                addressMissing={!profile.defaultAddressId}
                defaultVegOnly={wantsVegOnly(profile.dietary)}
                vegan={isVegan(profile.dietary)}
                dietCheck={menu.diet_check}
              />
            )}
          </div>
        </div>
      </main>
    </>
  );
}
