"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink, Loader2, Minus, Plus, RefreshCw } from "lucide-react";
import { useApi } from "./api-context";
import { errorText } from "./use-add-to-cart";
import { formatINR } from "@/lib/utils";

function CartThumb({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-well">
      <Image src={src} alt="" fill sizes="56px" className="object-cover" onError={() => setFailed(true)} />
    </span>
  );
}

interface CartItem {
  menu_item_id: string;
  name: string;
  quantity: number;
  /** Set only when Swiggy's fields make per-item vs per-line unambiguous. */
  price_each?: number | null;
  price_line?: number | null;
  image_url?: string | null;
  in_stock?: boolean;
}

interface Cart {
  cart_id: string | null;
  restaurant: { id?: string; name?: string; area?: string } | null;
  delivery_eta?: string | null;
  needsAddress?: boolean;
  items: CartItem[];
  /** Every charge Swiggy sent, in its order (see src/lib/cart-bill.ts). */
  bill?: { lines: { label: string; amount: number }[]; to_pay: number | null; unbalanced: boolean } | null;
  offers?: { coupon_applied?: string; coupon_discount?: number } | null;
  glucose?: {
    scored_items: number;
    unscored_items: number;
    total_carbs_g: number;
    total_calories: number;
    /** Roughly what this person's day allows, from their calorie target. */
    day_carbs_g?: number;
  };
}

/** A cart-shaped response, as opposed to `{ success: false, message }`. */
function isCart(data: unknown): data is Cart {
  return typeof data === "object" && data !== null && Array.isArray((data as Cart).items);
}

/** Swiggy's failures can say that only another address will help. */
function cartError(data: unknown, fallback: string): string {
  const text = errorText(data, fallback);
  return (data as { recovery?: unknown } | null)?.recovery ? `${text} Pick another address in Settings.` : text;
}

/**
 * The cart, its bill and what it adds up to. Signed in it is the real Swiggy
 * cart, read again on every visit. On /sample the same component reads the
 * sample's cart, and leaves out the parts that hand over to Swiggy.
 */
export function CartView({ addressLabel = null, version = 0 }: { addressLabel?: string | null; version?: number }) {
  const { fetch, sample } = useApi();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Which line is being changed, or "clear" for the whole cart.
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const region = useRef<HTMLDivElement>(null);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/cart");
      const data: unknown = await res.json().catch(() => ({}));
      if (!res.ok || !isCart(data)) throw new Error(cartError(data, "Couldn't load the cart."));
      setCart(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Couldn't load the cart.");
    } finally {
      setLoading(false);
    }
  }

  // `version` changes when something else, such as the agent, changed the cart.
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `load` is new on every render
  }, [version]);

  // Removing the last of a dish removes the button that was pressed with it.
  // Keep the keyboard in the cart rather than back at the top of the page.
  const keepFocus = () =>
    window.setTimeout(() => {
      if (document.activeElement === document.body) region.current?.focus({ preventScroll: true });
    }, 0);

  async function setQuantity(item: CartItem, quantity: number) {
    const restaurantId = cart?.restaurant?.id;
    const restaurantName = cart?.restaurant?.name;
    if (busy !== null || !restaurantId || !restaurantName) return;
    setBusy(item.menu_item_id);
    setActionError(null);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId, restaurantName, menuItemId: item.menu_item_id, quantity, mode: "set" })
      });
      const data: unknown = await res.json().catch(() => ({}));
      if (!res.ok || !isCart(data)) {
        throw new Error(cartError(data, "That change didn't go through."));
      }
      setCart(data);
      keepFocus();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "That change didn't go through.");
    } finally {
      setBusy(null);
    }
  }

  async function clearCart() {
    setBusy("clear");
    setActionError(null);
    try {
      const res = await fetch("/api/cart", { method: "DELETE" });
      if (!res.ok) {
        throw new Error(cartError(await res.json().catch(() => ({})), "Couldn't empty the cart."));
      }
      setConfirmClear(false);
      await load();
      keepFocus();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Couldn't empty the cart.");
    } finally {
      setBusy(null);
    }
  }

  if (loading && !cart) {
    return (
      <div role="status" className="plate space-y-3 p-4">
        <span className="sr-only">Loading the cart</span>
        <span className="skeleton block h-5 w-2/5 rounded" />
        <span className="skeleton block h-11 rounded-xl" />
        <span className="skeleton block h-11 rounded-xl" />
      </div>
    );
  }

  if (loadError) {
    const expired = /expired/i.test(loadError);
    return (
      <div className="plate p-4" role="alert">
        <p className="font-semibold">The cart didn&apos;t load</p>
        <p className="mt-1 text-sm text-ink-soft">{loadError}</p>
        {expired ? (
          <a href="/api/auth/swiggy/login" className="btn-primary mt-3">
            Reconnect Swiggy
          </a>
        ) : (
          <button type="button" onClick={load} className="btn-primary mt-3">
            <RefreshCw size={17} aria-hidden /> Try again
          </button>
        )}
      </div>
    );
  }

  if (cart?.needsAddress) {
    return (
      <div className="plate p-4">
        <p className="font-semibold">Choose a delivery address first</p>
        <p className="mt-1 text-sm text-ink-soft">
          A Swiggy cart belongs to one delivery address, so there is no cart to show until you pick one.
        </p>
        <Link href="/settings" className="btn-primary mt-3">
          Pick an address in Settings
        </Link>
      </div>
    );
  }

  const items = cart?.items ?? [];

  if (items.length === 0) {
    return (
      <div ref={region} tabIndex={-1} className="plate p-4 outline-none">
        <p className="font-semibold">The cart is empty</p>
        <p className="mt-1 text-sm text-ink-soft">
          {sample
            ? "Press + beside a dish, or ask for lunch and let the agent add two."
            : "Ask for something to eat, then add a dish from the list. It goes into your real Swiggy cart and shows up here."}
        </p>
        {!sample && (
          <Link href="/chat" className="btn-primary mt-3">
            Go to chat
          </Link>
        )}
      </div>
    );
  }

  const g = cart?.glucose;
  const bill = cart?.bill;
  // The cart response often carries only a restaurant name, and the update
  // call needs the id. Without it, quantities are read-only here.
  const canEdit = Boolean(cart?.restaurant?.id && cart?.restaurant?.name);

  return (
    <div ref={region} tabIndex={-1} className="space-y-3 outline-none">
      <section className="plate px-4 pb-3 pt-3.5" aria-label="Cart">
        <p className="text-base font-semibold">{cart?.restaurant?.name ?? "Swiggy cart"}</p>
        {cart?.restaurant?.area && <p className="text-xs text-ink-muted">{cart.restaurant.area}</p>}
        {/* A Swiggy cart belongs to one address. If the Swiggy app has another
            one selected, this cart looks like it vanished, so it is named. */}
        {addressLabel && <p className="text-xs text-ink-muted">Delivering to {addressLabel}</p>}
        {cart?.delivery_eta && <p className="text-xs text-ink-muted">Delivery in about {cart.delivery_eta}</p>}

        <ul className="rows mt-2.5 border-t border-well">
          {items.map((i) => {
            const lineBusy = busy === i.menu_item_id;
            const outOfStock = i.in_stock === false;
            return (
              <li key={i.menu_item_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                {i.image_url && <CartThumb src={i.image_url} />}
                <div className="min-w-0 flex-1 basis-28">
                  <p className="break-words text-sm font-semibold leading-snug">{i.name}</p>
                  {outOfStock && <p className="text-xs font-semibold text-rust">Out of stock</p>}
                  {typeof i.price_line === "number" && (
                    <p className="text-sm tabular-nums text-ink-soft">
                      {formatINR(i.price_line)}
                      {typeof i.price_each === "number" && Number(i.quantity) > 1 && (
                        <span className="text-xs text-ink-muted">, {formatINR(i.price_each)} each</span>
                      )}
                    </p>
                  )}
                </div>

                {canEdit ? (
                  <div className="flex shrink-0 items-center rounded-xl bg-ground" role="group" aria-label={`Quantity of ${i.name}`}>
                    <button
                      type="button"
                      onClick={() => setQuantity(i, i.quantity - 1)}
                      // Not `disabled`: that would drop the keyboard focus on
                      // every press while the change is on its way.
                      aria-disabled={busy !== null || undefined}
                      className="inline-flex size-11 items-center justify-center rounded-xl text-ink hover:bg-well aria-disabled:opacity-50"
                      aria-label={i.quantity <= 1 ? `Remove ${i.name}` : `One fewer ${i.name}`}
                    >
                      <Minus size={17} aria-hidden />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                      {lineBusy ? <Loader2 size={16} className="mx-auto animate-spin" aria-label="Updating" /> : i.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity(i, i.quantity + 1)}
                      disabled={outOfStock}
                      aria-disabled={busy !== null || undefined}
                      className="inline-flex size-11 items-center justify-center rounded-xl text-ink hover:bg-well disabled:opacity-50 aria-disabled:opacity-50"
                      aria-label={`One more ${i.name}`}
                    >
                      <Plus size={17} aria-hidden />
                    </button>
                  </div>
                ) : (
                  <p className="shrink-0 text-sm tabular-nums text-ink-soft">
                    <span className="sr-only">Quantity </span>&times;{i.quantity}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {actionError && (
          <p className="border-t border-well py-2 text-sm text-rust" role="alert">
            {actionError}
          </p>
        )}

        {/* Every charge as it was sent; nothing is worked out here. */}
        {bill && (
          <dl className="border-t border-well pt-2.5 text-sm">
            {bill.lines.map((l, idx) => (
              <Line key={`${l.label}-${idx}`} label={l.label} value={money(l.amount)} />
            ))}
            <div className="flex items-baseline justify-between gap-3 pt-1 text-lg font-semibold">
              <dt>To pay</dt>
              <dd className="tabular-nums">{typeof bill.to_pay === "number" ? formatINR(bill.to_pay) : "Shown in Swiggy"}</dd>
            </div>
          </dl>
        )}
        {cart?.offers?.coupon_applied && <p className="text-sm text-leaf">Coupon {cart.offers.coupon_applied} applied</p>}
        {bill?.unbalanced && (
          <p className="mt-2 text-sm text-rust">
            These charges don&apos;t add up to the total Swiggy gave, so one is missing from what it sent. The Swiggy app
            shows the full bill.
          </p>
        )}
        {sample && <p className="text-xs text-ink-muted">Prices and charges are made up.</p>}

        {g && <Estimate g={g} />}
      </section>

      {!sample && (
        <p className="px-1 text-xs text-ink-muted">
          Swiggy sets these amounts for the address above. The Swiggy app can show another total when a different address,
          a coupon or a Swiggy One discount is in use there. The app&apos;s total is the one you pay. A Swiggy cart holds
          dishes from one restaurant, and GlycoCart asks before emptying it to start another.
        </p>
      )}

      {/* The deliberate end of the road. See cart-tools.ts for why. */}
      {sample ? (
        <section className="rounded-2xl bg-well px-4 py-3" aria-labelledby="stop-heading">
          <h3 id="stop-heading" className="text-base font-semibold">
            GlycoCart stops here.
          </h3>
          <p className="text-sm text-ink-soft">
            The agent has no tool that can order or pay. With an account, you check out in Swiggy yourself.
          </p>
        </section>
      ) : (
        <section className="plate px-4 pb-4 pt-3.5" aria-labelledby="stop-heading">
          <h2 id="stop-heading" className="text-base font-semibold">
            GlycoCart stops here
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            It cannot place your order, because a Swiggy order can&apos;t be cancelled from an app, only by phoning
            Swiggy. This is your real cart, so you check out in Swiggy yourself.
          </p>
          <a
            href="https://www.swiggy.com/checkout"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-swiggy mt-3 w-full"
          >
            Open Swiggy to check out <ExternalLink size={17} aria-hidden />
            <span className="sr-only">(opens a new tab)</span>
          </a>
          <p className="mt-2.5 text-xs text-ink-muted">
            Not seeing it there? Carts belong to an address, so pick the same one in the Swiggy app.
          </p>
        </section>
      )}

      {!confirmClear ? (
        <button type="button" onClick={() => setConfirmClear(true)} disabled={busy !== null} className="btn-ghost !text-rust">
          Empty the cart
        </button>
      ) : (
        <div className="plate p-4" role="group" aria-labelledby="clear-q">
          <p id="clear-q" className="text-sm font-semibold">
            {sample ? "Take every dish out of the sample cart?" : "Take every dish out of your Swiggy cart? It empties in the Swiggy app too."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={clearCart} disabled={busy !== null} className="btn-danger">
              {busy === "clear" && <Loader2 size={17} className="animate-spin" aria-hidden />}
              Empty the cart
            </button>
            <button type="button" onClick={() => setConfirmClear(false)} disabled={busy === "clear"} autoFocus className="btn-line">
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const money = (n: number) => (n < 0 ? `-${formatINR(-n)}` : formatINR(n));

/**
 * What the cart adds up to. When no dish was recognised the totals would read
 * as zero carbs, which is an invented number, so they are not shown at all.
 */
function Estimate({ g }: { g: NonNullable<Cart["glucose"]> }) {
  const total = g.scored_items + g.unscored_items;
  return (
    <div className="mt-2.5 border-t border-well pt-2.5 text-sm">
      <h3 className="section-label">Estimated for this cart</h3>
      {g.scored_items === 0 ? (
        <p className="mt-1 text-ink-soft">
          None of these dishes is in the food tables, so there is no estimate. Swiggy publishes no nutrition figures, and
          GlycoCart does not guess.
        </p>
      ) : (
        <>
          <dl className="mt-1">
            <Line
              label="Carbs, about"
              value={g.day_carbs_g ? `${g.total_carbs_g} g of ${g.day_carbs_g} g a day` : `${g.total_carbs_g} g`}
            />
            <Line label="Energy, about" value={`${g.total_calories.toLocaleString("en-IN")} kcal`} />
          </dl>
          {g.unscored_items > 0 && (
            <p className="mt-1 text-xs text-ink-muted">
              {g.unscored_items} of {total} {total === 1 ? "dish" : "dishes"} could not be estimated and{" "}
              {g.unscored_items === 1 ? "is" : "are"} left out of these.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-ink-soft">
      <dt>{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
