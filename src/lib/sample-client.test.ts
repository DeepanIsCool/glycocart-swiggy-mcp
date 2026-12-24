/**
 * The made-up menu, and the stand-in for Swiggy's server on /sample.
 *
 * It has to answer in the shapes the live server uses, or the sample would be
 * exercising different code from the app. And nothing in it may pass for a real
 * restaurant.
 *
 * Run: npm run test:sample-client
 */
import assert from "node:assert";
import { EMPTY_CART, readCart, sampleClient, type SampleCart, type SampleStore } from "./sample/client";
import { LUNCH, SAMPLE_DISHES, SAMPLE_KITCHENS, searchSampleMenu } from "./sample/menu";
import { readDetails, DEFAULT_DETAILS } from "./sample/person";
import { FORBIDDEN_TOOLS } from "./tools";

export function memoryStore(cart: SampleCart = EMPTY_CART): SampleStore {
  let c = cart;
  return { get: () => c, set: (next) => void (c = next) };
}

const body = (r: any) => JSON.parse(r.content[0].text);

async function main() {
  // --- The menu --------------------------------------------------------------
  assert.equal(new Set(SAMPLE_DISHES.map((d) => d.id)).size, SAMPLE_DISHES.length, "dish ids are unique");
  assert.equal(new Set(SAMPLE_DISHES.map((d) => d.name)).size, SAMPLE_DISHES.length, "dish names are unique");
  for (const k of Object.values(SAMPLE_KITCHENS)) assert.match(k.name, /^Sample /, `${k.name} must say it is a sample`);
  assert.ok(!/https?:|image|rating/i.test(JSON.stringify(SAMPLE_DISHES)), "no photos, links or ratings are invented");
  assert.deepEqual(
    LUNCH.map((d) => d.name),
    ["Chole Bhature", "Hyderabadi Chicken Biryani", "Masala Dosa", "Butter Naan", "Rajma Curry", "Paneer Tikka", "Dal Tadka", "Undhiyu"]
  );
  assert.deepEqual(searchSampleMenu("Lunch"), LUNCH);
  assert.equal(searchSampleMenu("biryani").length, 3);
  assert.deepEqual(searchSampleMenu("dosas").map((d) => d.name), ["Masala Dosa"]);
  assert.deepEqual(searchSampleMenu("pizza"), []);
  assert.deepEqual(searchSampleMenu("  "), []);

  // --- Payload shapes --------------------------------------------------------
  const store = memoryStore();
  const client: any = sampleClient(store);
  const search = body(await client.callTool({ name: "search_menu", arguments: { query: "lunch", vegFilter: 1 } }));
  assert.equal(search.items.length, 8, "the stand-in returns every dish; the app's diet rule does the leaving out");
  assert.deepEqual(Object.keys(search.items[0]).sort(), [
    "inStock", "isVeg", "menu_item_id", "name", "price", "restaurant_id", "restaurant_name"
  ]);

  const empty = body(await client.callTool({ name: "get_food_cart", arguments: {} }));
  assert.deepEqual(empty.data.data.items, [], "the cart is nested twice, as the live server nests it");

  const add = (dish: string, kitchen: keyof typeof SAMPLE_KITCHENS, quantity = 1) =>
    client.callTool({
      name: "update_food_cart",
      arguments: { restaurantId: SAMPLE_KITCHENS[kitchen].id, cartItems: [{ menu_item_id: `sample-${dish}`, quantity }] }
    });
  assert.equal((await add("paneer-tikka", "tandoor", 2)).isError, false);
  const cart = body(await client.callTool({ name: "get_food_cart", arguments: {} })).data.data;
  assert.deepEqual(cart.restaurant, { name: "Sample Tandoor" }, "the live cart sends a name and no id, so neither does this");
  assert.deepEqual(cart.pricing, { item_total: 518, delivery_charge: 30, taxes_and_charges: 20, to_pay: 568 });

  // Swiggy drops another restaurant's dishes without a word. So must this, or
  // the app's guard would be protecting against nothing.
  await add("masala-dosa", "udupi");
  assert.deepEqual(store.get(), { kitchen: "udupi", lines: [{ id: "sample-masala-dosa", quantity: 1 }] });
  assert.equal((await add("masala-dosa", "tandoor")).isError, true, "a dish from the wrong kitchen is refused");

  await client.callTool({ name: "flush_food_cart", arguments: {} });
  assert.deepEqual(store.get(), EMPTY_CART);

  // --- Nothing that orders, books or pays ------------------------------------
  for (const name of [...FORBIDDEN_TOOLS, "constructor", "made_up"]) {
    assert.equal((await client.callTool({ name, arguments: {} })).isError, true, `${name} must be refused`);
  }

  // --- What comes back from this browser's storage is checked ----------------
  assert.deepEqual(readCart(null), EMPTY_CART);
  assert.deepEqual(readCart({ kitchen: "tandoor", lines: [{ id: "sample-masala-dosa", quantity: 1 }] }), EMPTY_CART);
  assert.deepEqual(readCart({ kitchen: "udupi", lines: [{ id: "sample-masala-dosa", quantity: 2 }, { id: "x", quantity: 1 }] }), {
    kitchen: "udupi",
    lines: [{ id: "sample-masala-dosa", quantity: 2 }]
  });
  assert.deepEqual(readDetails("junk"), DEFAULT_DETAILS);
  assert.deepEqual(readDetails({ condition: "t2d", diet: null, avoids: ["Maida", "Nonsense"] }), {
    condition: "t2d",
    diet: null,
    avoids: ["Maida"]
  });

  console.log("sample-client: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
