import type { Client } from "@modelcontextprotocol/client";
import type { CartMemory } from "../cart-tools";
import { SAMPLE_DISHES, SAMPLE_KITCHENS, searchSampleMenu, type SampleDish } from "./menu";

/**
 * Stands in for Swiggy's MCP server on /sample.
 *
 * It answers with the payload shapes the live server was seen to send, quirks
 * included: search at the top level, the cart nested twice and without a
 * restaurant id, and an update that replaces the whole cart and silently drops
 * another restaurant's dishes. The app's real tools do the rest, so the
 * one-restaurant guard is exercised here rather than acted out.
 *
 * Search returns every matching dish whatever the diet filter says; leaving
 * dishes out for the diet is the app's job, and this way the visitor sees it.
 */

export interface SampleCart {
  kitchen: keyof typeof SAMPLE_KITCHENS | null;
  lines: { id: string; quantity: number }[];
}

export interface SampleStore {
  get(): SampleCart;
  set(cart: SampleCart): void;
}

export const EMPTY_CART: SampleCart = { kitchen: null, lines: [] };
/** Made-up charges, so the bill has more than one line. */
export const SAMPLE_CHARGES = { delivery: 30, taxes: 20 };

const byId = (id: unknown): SampleDish | undefined => SAMPLE_DISHES.find((d) => d.id === String(id));

/** A cart read back from storage, kept only if every line is a real sample dish of one kitchen. */
export function readCart(v: unknown): SampleCart {
  const c = (v ?? {}) as Partial<SampleCart>;
  if (!c.kitchen || !(c.kitchen in SAMPLE_KITCHENS) || !Array.isArray(c.lines)) return EMPTY_CART;
  const lines = c.lines
    .filter((l) => byId(l?.id)?.kitchen === c.kitchen && Number.isInteger(l.quantity) && l.quantity > 0 && l.quantity <= 50)
    .map((l) => ({ id: l.id, quantity: l.quantity }));
  return lines.length ? { kitchen: c.kitchen, lines } : EMPTY_CART;
}

export function sampleClient(store: SampleStore): Client {
  const ok = (body: unknown) => ({ content: [{ type: "text", text: JSON.stringify(body) }], isError: false });
  const refuse = (message: string) => ({
    content: [{ type: "text", text: JSON.stringify({ success: false, error: { message } }) }],
    isError: true
  });

  const handlers: Record<string, (args: any) => unknown> = {
    search_menu: ({ query }) => {
      const hits = searchSampleMenu(String(query ?? ""));
      return ok({
        items: hits.map((d) => ({
          menu_item_id: d.id,
          name: d.name,
          isVeg: d.veg,
          price: d.price,
          restaurant_id: SAMPLE_KITCHENS[d.kitchen].id,
          restaurant_name: SAMPLE_KITCHENS[d.kitchen].name,
          inStock: 1
        })),
        totalItems: hits.length,
        hasMore: false
      });
    },

    get_food_cart: () => {
      const cart = store.get();
      const items = cart.lines.flatMap((l) => {
        const d = byId(l.id);
        return d
          ? [{ menu_item_id: d.id, name: d.name, quantity: l.quantity, final_price: d.price, total: d.price * l.quantity }]
          : [];
      });
      const itemTotal = items.reduce((sum, i) => sum + i.total, 0);
      return ok({
        data: {
          data: {
            cart_id: items.length ? "sample-cart" : null,
            restaurant: cart.kitchen && items.length ? { name: SAMPLE_KITCHENS[cart.kitchen].name } : null,
            items,
            pricing: items.length
              ? {
                  item_total: itemTotal,
                  delivery_charge: SAMPLE_CHARGES.delivery,
                  taxes_and_charges: SAMPLE_CHARGES.taxes,
                  to_pay: itemTotal + SAMPLE_CHARGES.delivery + SAMPLE_CHARGES.taxes
                }
              : null
          }
        }
      });
    },

    update_food_cart: ({ restaurantId, cartItems }) => {
      const kitchen = (Object.keys(SAMPLE_KITCHENS) as (keyof typeof SAMPLE_KITCHENS)[]).find(
        (k) => SAMPLE_KITCHENS[k].id === restaurantId
      );
      const lines = (Array.isArray(cartItems) ? cartItems : []).map((c: any) => ({
        id: String(c?.menu_item_id),
        quantity: Number(c?.quantity) || 0
      }));
      if (!kitchen || !lines.length || lines.some((l) => byId(l.id)?.kitchen !== kitchen)) {
        return refuse("That dish is not on this kitchen's sample menu.");
      }
      store.set({ kitchen, lines: lines.filter((l) => l.quantity > 0) });
      return ok({ statusMessage: "CART_UPDATED_SUCCESSFULLY", data: {} });
    },

    flush_food_cart: () => {
      store.set(EMPTY_CART);
      return ok({ statusMessage: "CART_FLUSHED_SUCCESSFULLY", data: {} });
    }
  };

  return {
    async callTool({ name, arguments: args }: { name: string; arguments?: unknown }) {
      const run = Object.prototype.hasOwnProperty.call(handlers, name) ? handlers[name] : null;
      return run ? run(args ?? {}) : refuse(`The sample has nothing behind ${name}.`);
    }
  } as unknown as Client;
}

/** The sample's CartMemory: the kitchen is already in the cart store. */
export function sampleMemory(store: SampleStore): CartMemory {
  return {
    remember: async () => {},
    recall: async () => {
      const { kitchen } = store.get();
      return kitchen ? { ...SAMPLE_KITCHENS[kitchen] } : null;
    }
  };
}
