import { z } from "zod";
import { linePrice, normalizeBill } from "./cart-bill";
import { tool } from "ai";
import type { Client } from "@modelcontextprotocol/client";
import { callSwiggyRaw, unwrapSwiggy } from "./swiggy-tools";
import { predictGlucoseResponse } from "./glycemic";
import { estimateNutrition, dishFromEstimate } from "./nutrition-estimate";
import type { UserProfile } from "./profile";
import { softCarbCap } from "./daily-log";
import { swiggyImageUrl } from "./swiggy-image";

/**
 * Swiggy cart tools.
 *
 * DELIBERATELY EXCLUDES `place_food_order`, `confirm_order` and
 * `get_payment_options`. Swiggy food orders cannot be cancelled through the
 * API — their docs say to phone customer care — so GlycoCart builds the cart
 * and the user completes checkout in the Swiggy app. The agent cannot place an
 * order because the tool is not registered: this is enforced by absence, not
 * by asking the model nicely.
 */

export interface CartLine {
  menu_item_id: string;
  name: string;
  quantity: number;
  price?: number;
}

/** Combined estimated carbs and calories for everything in the cart. */
function summariseCartGlucose(items: any[], profile: UserProfile) {
  let scored = 0;
  let unscored = 0;
  let carbs = 0;
  let calories = 0;
  let worstPeak = 0;

  for (const line of items) {
    const qty = Number(line?.quantity) || 1;
    const est = estimateNutrition(String(line?.name ?? ""));
    if (!est) {
      unscored += 1;
      continue;
    }
    scored += 1;
    carbs += est.carbs * qty;
    calories += est.calories * qty;
    const pred = predictGlucoseResponse(
      dishFromEstimate({ name: String(line?.name ?? "") }, est),
      profile
    );
    worstPeak = Math.max(worstPeak, pred.peakMgDl);
  }

  return {
    scored_items: scored,
    unscored_items: unscored,
    total_carbs_g: Math.round(carbs),
    total_calories: Math.round(calories),
    // A day's rough carb allowance, so a cart's carbs have something to be read against.
    day_carbs_g: softCarbCap(profile),
    highest_single_item_peak_mg_dl: worstPeak || null,
    note:
      unscored > 0
        ? `${unscored} item(s) could not be estimated and are excluded from these totals, so say so.`
        : "Estimated from dish names, not measured."
  };
}

/**
 * Combine what's already in the cart with the lines being set.
 *
 * Existing lines are kept; an incoming line for the same item replaces it, so a
 * quantity of 0 still removes. Ids are compared as strings because Swiggy
 * returns them as numbers in the cart and accepts them as strings on update.
 */
export function mergeCartItems(
  existing: any[],
  incoming: { menu_item_id?: string; quantity?: number }[],
  mode: "set" | "add" = "set"
): { menu_item_id: string; quantity: number }[] {
  const byId = new Map<string, number>();
  for (const line of existing ?? []) {
    const id = String(line?.menu_item_id ?? "");
    if (id) byId.set(id, Number(line?.quantity) || 0);
  }
  for (const line of incoming) {
    const id = String(line?.menu_item_id ?? "");
    if (!id) continue;
    const q = Number(line?.quantity) || 0;
    // "add" is what an Add button means: one more of it. Setting 1 instead
    // reset a dish already in the cart at 3 back to 1, while saying "Added".
    byId.set(id, mode === "add" ? (byId.get(id) ?? 0) + q : q);
  }

  return [...byId.entries()]
    .filter(([, quantity]) => quantity > 0)
    .map(([menu_item_id, quantity]) => ({ menu_item_id, quantity }));
}

function shapeCart(res: any, profile: UserProfile) {
  if (res?.success === false) return res;
  const data = unwrapSwiggy<any>(res);
  const items = data?.items ?? [];

  return {
    cart_id: data?.cart_id ?? null,
    restaurant: data?.restaurant ?? null,
    // Swiggy's `deliverySubtitle` is the delivery ETA ("35-40 mins"), not an
    // address. It was shown as "Delivering to 35-40 mins".
    delivery_eta: data?.restaurant?.deliverySubtitle ?? null,
    items: items.map((i: any) => {
      const { each, line } = linePrice(i);
      return {
        menu_item_id: String(i.menu_item_id),
        name: i.name,
        quantity: i.quantity,
        // Per item and per line only when Swiggy's fields make it unambiguous.
        price_each: each,
        price_line: line,
        image_url: swiggyImageUrl(i.imageUrl),
        in_stock: i.in_stock === undefined ? true : Boolean(i.in_stock)
      };
    }),
    // Pricing always comes from Swiggy, never computed here. `bill` is every
    // charge Swiggy sent, in its order; `pricing` is the raw object.
    pricing: data?.pricing ?? null,
    bill: normalizeBill(data?.pricing ?? data?.bill ?? data?.billDetails ?? data?.bill_details ?? data?.billing),
    offers: data?.offers ?? null,
    glucose: summariseCartGlucose(items, profile),
    checkout_note:
      "GlycoCart does not place orders. Once the cart is right, the user completes checkout in the Swiggy app — Swiggy orders cannot be cancelled via API, so we deliberately stop here."
  };
}

/**
 * Where the cart's restaurant id is remembered. Optional so the tools stay
 * testable without a database; the chat route and /api/cart both pass one, so
 * a cart built by the agent can be edited from the Cart tab and vice versa.
 */
export interface CartMemory {
  remember(restaurantId: string, restaurantName: string): Promise<void>;
  recall(): Promise<{ id: string; name: string } | null>;
}

export function buildCartTools(client: Client, profile: UserProfile, memory?: CartMemory) {
  /**
   * A Swiggy cart belongs to one address. The agent used to pass whichever
   * address it chose, so a cart built in chat could sit on a different address
   * from the one the Cart tab reads, and look empty there. Every cart call uses
   * the saved default when there is one.
   */
  const cartAddress = (asked: string | undefined) => profile.defaultAddressId ?? asked ?? "";

  /** Attach the remembered restaurant id when the cart names the same restaurant. */
  async function withRestaurantId(cart: any) {
    if (!memory || !cart || cart.success === false || !cart.restaurant?.name || cart.restaurant.id) return cart;
    try {
      const saved = await memory.recall();
      if (saved && saved.name.trim().toLowerCase() === String(cart.restaurant.name).trim().toLowerCase()) {
        return { ...cart, restaurant: { ...cart.restaurant, id: saved.id } };
      }
    } catch (err) {
      console.error("Could not read cart restaurant", err);
    }
    return cart;
  }

  const readCart = async (addressId: string) =>
    withRestaurantId(shapeCart(await callSwiggyRaw(client, "get_food_cart", { addressId }), profile));

  return {
    get_food_cart: tool({
      description:
        "Get the user's current Swiggy cart with real pricing and the combined estimated carbs and calories. Call before suggesting changes so you know what's already in it.",
      parameters: z.object({
        addressId: z.string().optional().describe("ignored when the user has a saved default address")
      }),
      execute: async ({ addressId }) => readCart(cartAddress(addressId))
    }),

    update_food_cart: tool({
      description:
        "Add or change items in the Swiggy cart. A Swiggy cart belongs to ONE restaurant: if the cart already holds items from a different restaurantId, do NOT call this — tell the user and ask whether to clear the cart first. Quantity 0 removes an item.",
      parameters: z.object({
        restaurantId: z.string().describe("the restaurant these items belong to"),
        addressId: z.string().optional().describe("ignored when the user has a saved default address"),
        restaurantName: z.string().describe("required — the cart guard compares by name, not id"),
        cartItems: z
          .array(
            z.object({
              menu_item_id: z.string(),
              quantity: z.coerce.number().min(0)
            })
          )
          .min(1),
        mode: z
          .enum(["set", "add"])
          .optional()
          .describe("set (default): quantity is the new total. add: quantity is added to what is already in the cart.")
      }),
      execute: async ({ restaurantId, addressId: asked, restaurantName, cartItems, mode }) => {
        const addressId = cartAddress(asked);
        // Guard the single-restaurant rule server-side. Swiggy silently WIPES the
        // cart when you add from another restaurant — verified live — so this
        // must be caught before the call, not reported after.
        //
        // Compare by NAME, not id: the cart response returns only
        // { name, deliverySubtitle } with no restaurant id, so an id comparison
        // silently never matched and the guard never fired.
        const read = await callSwiggyRaw(client, "get_food_cart", { addressId });
        // If the cart can't be read, neither the guard nor the merge can run,
        // and writing would replace whatever is there. Stop instead.
        if (read?.success === false) return read;
        const current = unwrapSwiggy<any>(read);
        const currentName: string | undefined = current?.restaurant?.name;
        const hasItems = (current?.items?.length ?? 0) > 0;
        const sameRestaurant =
          !currentName ||
          !restaurantName ||
          currentName.trim().toLowerCase() === restaurantName.trim().toLowerCase();

        if (hasItems && !sameRestaurant) {
          return {
            success: false,
            conflict: "different_restaurant",
            current_restaurant: currentName,
            message: `The cart already has items from ${currentName}. Swiggy carts hold one restaurant at a time, and adding from another silently empties it. Ask the user whether to discard that cart; only call flush_food_cart once they agree, then retry.`
          };
        }

        // Swiggy treats `cartItems` as the WHOLE cart, not a delta: sending one
        // line replaces everything already in it. Adding a second dish silently
        // dropped the first — seen live. Merge what's already there, letting the
        // incoming lines win (including quantity 0, which removes).
        const merged = mergeCartItems(current?.items ?? [], cartItems, mode ?? "set");

        // Removing the last line leaves nothing to send, and update_food_cart
        // requires at least one item — emptying is a different call.
        if (merged.length === 0) {
          await callSwiggyRaw(client, "flush_food_cart", {});
          return readCart(addressId);
        }

        const res = await callSwiggyRaw(client, "update_food_cart", {
          restaurantId,
          addressId,
          restaurantName,
          cartItems: merged
        });
        if (res?.success === false) return res;
        try {
          await memory?.remember(restaurantId, restaurantName);
        } catch (err) {
          console.error("Could not remember cart restaurant", err);
        }
        // update_food_cart answers with a status, not the cart. Read it back so
        // the agent and the Cart tab see the same lines and totals.
        return readCart(addressId);
      }
    }),

    flush_food_cart: tool({
      description: "Empty the Swiggy cart. Only call after the user has explicitly agreed to discard it.",
      parameters: z.object({}),
      execute: async () => callSwiggyRaw(client, "flush_food_cart", {})
    }),

    // Both coupon tools need identifiers the live schema requires — calling them
    // bare (as we used to) fails validation before it reaches Swiggy.
    fetch_food_coupons: tool({
      description: "List coupons available for the current cart. Needs the cart's restaurantId.",
      parameters: z.object({
        restaurantId: z.string(),
        addressId: z.string().optional().describe("ignored when the user has a saved default address"),
        couponCode: z.string().optional().describe("only to check one specific code")
      }),
      execute: async ({ restaurantId, addressId, couponCode }) =>
        callSwiggyRaw(client, "fetch_food_coupons", { restaurantId, addressId: cartAddress(addressId), couponCode })
    }),

    apply_food_coupon: tool({
      description:
        "Apply a coupon code to the current cart, then report the new total. Get cartId from get_food_cart first.",
      parameters: z.object({
        couponCode: z.string().min(1),
        addressId: z.string().optional().describe("ignored when the user has a saved default address"),
        cartId: z.string().optional()
      }),
      execute: async ({ couponCode, addressId, cartId }) => {
        const address = cartAddress(addressId);
        return withRestaurantId(
          shapeCart(await callSwiggyRaw(client, "apply_food_coupon", { couponCode, addressId: address, cartId }), profile)
        );
      }
    })
  };
}
