"use client";

import { useCallback, useRef, useState } from "react";
import { useApi } from "./api-context";
import type { Notice } from "./notice-bar";
import type { ScoredItem } from "./dish-row";

/** Both error shapes: the route's own are plain strings, Swiggy's are `{ message }`. */
export function errorText(data: any, fallback: string): string {
  if (typeof data?.error === "string" && data.error) return data.error;
  if (typeof data?.error?.message === "string" && data.error.message) return data.error.message;
  if (typeof data?.message === "string" && data.message) return data.message;
  return fallback;
}

/**
 * Adds one dish to the cart and says what happened. The one-restaurant rule is
 * checked by the cart tool, and reported here instead of emptying the cart.
 */
export function useAddToCart(options: {
  /** False until a delivery address has been picked. */
  ready: boolean;
  /** Where the cart can be seen: a link, or something to press. */
  viewCart: NonNullable<Notice["action"]>;
  onChange?: () => void;
}) {
  const { fetch, sample } = useApi();
  const [notice, setNotice] = useState<Notice | null>(null);
  // Each add reads, merges and rewrites the whole cart, so two overlapping adds
  // can drop the first dish. One at a time.
  const adding = useRef(false);

  async function add(item: ScoredItem) {
    if (adding.current) return;
    if (!options.ready) {
      setNotice({
        tone: "error",
        text: "Pick a delivery address in Settings first.",
        action: { href: "/settings", label: "Settings" }
      });
      return;
    }
    setNotice(null);
    adding.current = true;
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: item.restaurant_id,
          restaurantName: item.restaurant_name,
          menuItemId: item.id,
          quantity: 1,
          mode: "add"
        })
      });
      const data = await res.json().catch(() => ({}));
      if (data?.conflict === "different_restaurant") {
        setNotice({
          tone: "error",
          text: `The cart has dishes from ${data.current_restaurant}, and a Swiggy cart holds one restaurant at a time. Empty it first to start another.`,
          action: options.viewCart
        });
        return;
      }
      if (!res.ok || data?.success === false) {
        setNotice({ tone: "error", text: errorText(data, "Couldn't add that to the cart.") });
        return;
      }
      setNotice({
        tone: "success",
        text: sample ? `Added ${item.name} to the sample cart.` : `Added ${item.name} to your Swiggy cart.`,
        action: options.viewCart
      });
      options.onChange?.();
    } catch {
      setNotice({ tone: "error", text: sample ? "That didn't go through. Try again." : "Couldn't reach Swiggy. Try again." });
    } finally {
      adding.current = false;
    }
  }

  const dismiss = useCallback(() => setNotice(null), []);
  return { add, notice, setNotice, dismiss };
}
