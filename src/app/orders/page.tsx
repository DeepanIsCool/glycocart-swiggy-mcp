import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUid } from "@/lib/session";
import { getProfile } from "@/lib/db";
import { getSwiggyClient, closeClients } from "@/lib/swiggy-mcp-client";
import { RecoverIfExpired } from "@/components/session-recovery";
import { buildOrderTools } from "@/lib/orders-tools";
import { AppNav } from "@/components/app-nav";
import { OrderList, type PastOrder } from "@/components/order-list";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Orders", robots: { index: false } };

type LoadError = { message: string; action: "address" | "reconnect" | "retry" };

export default async function OrdersPage() {
  const uid = await getSessionUid();
  if (!uid) redirect("/");
  const profile = await getProfile(uid);
  if (!profile) redirect("/onboarding");

  let orders: PastOrder[] = [];
  let error: LoadError | null = null;

  if (!profile.defaultAddressId) {
    error = { message: "Pick a delivery address to see your Swiggy orders.", action: "address" };
  } else {
    const client = await getSwiggyClient();
    if (!client) {
      error = { message: "Your Swiggy session has expired.", action: "reconnect" };
    } else {
      try {
        const tools = buildOrderTools(client, profile);
        const res: any = await tools.get_food_orders.execute(
          { addressId: profile.defaultAddressId },
          { toolCallId: "page", messages: [] } as any
        );
        orders = res?.orders ?? [];
        if (res?.success === false) {
          // A saved address deleted in the Swiggy app fails every retry; the
          // fix is picking another one.
          error = res?.recovery
            ? { message: "Your saved delivery address is no longer on your Swiggy account.", action: "address" }
            : { message: "Swiggy didn't return your orders.", action: "retry" };
        }
      } catch {
        error = { message: "Swiggy didn't return your orders.", action: "retry" };
      } finally {
        await closeClients(client);
      }
    }
  }

  return (
    <>
      <AppNav />
      <main id="main" className="app-scroll px-4 sm:px-8 pt-8">
        <div className="max-w-2xl mx-auto">
          <div className="mb-6">
            <h1 className="display text-4xl">Orders</h1>
            <p className="text-ink-muted text-sm mt-1">
              Orders you placed in Swiggy, each with an estimate of its carbs.
            </p>
          </div>

          {error && (
            // An expired access token can't be refreshed while rendering here;
            // try once through a route handler before asking to reconnect.
            <RecoverIfExpired expired={error.action === "reconnect"}>
            <div className="plate p-5 mb-4" role="alert">
              <p className="font-semibold mb-1">Orders didn&apos;t load</p>
              <p className="text-sm text-ink-soft">{error.message}</p>
              <div className="mt-4">
                {error.action === "address" && (
                  <Link href="/settings" className="btn-primary">
                    Pick an address in Settings
                  </Link>
                )}
                {error.action === "reconnect" && (
                  <a href="/api/auth/swiggy/login" className="btn-primary">
                    Reconnect Swiggy
                  </a>
                )}
                {/* A full navigation to this page re-runs the server fetch. */}
                {error.action === "retry" && (
                  <a href="/orders" className="btn-primary">
                    Try again
                  </a>
                )}
              </div>
            </div>
            </RecoverIfExpired>
          )}

          {!error && orders.length === 0 && (
            <div className="plate p-6">
              <p className="font-semibold mb-1">No orders yet</p>
              <p className="text-sm text-ink-muted">
                Orders you place in the Swiggy app for this delivery address show up here.
              </p>
              <Link href="/chat" className="btn-primary mt-4">
                Find something to eat
              </Link>
            </div>
          )}

          {orders.length > 0 && <OrderList orders={orders} />}
        </div>
      </main>
    </>
  );
}
