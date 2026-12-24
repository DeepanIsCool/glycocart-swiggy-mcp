/**
 * Every tool in words: the ones the agent can call, and the ones it is never
 * given. The conversation uses them to say what a step did; the landing page
 * uses them to list what the agent can and cannot do. `cart-safety` checks that
 * no tool is missing here.
 */

interface ToolWords {
  running: string;
  done: string;
  /** As an entry in a list: "Search dishes". */
  can: string;
}

export const TOOL_WORDS: Record<string, ToolWords> = {
  get_addresses: { running: "Reading your saved addresses", done: "Read your saved addresses", can: "Read your saved addresses" },
  search_restaurants: { running: "Searching restaurants near you", done: "Searched restaurants near you", can: "Search restaurants" },
  get_restaurant_menu: { running: "Reading the menu and ranking it", done: "Read the menu and ranked it", can: "Read a menu" },
  search_menu: { running: "Searching dishes", done: "Searched dishes and ranked them", can: "Search dishes" },
  get_food_cart: { running: "Checking the cart", done: "Checked the cart", can: "Read the food cart" },
  update_food_cart: { running: "Changing the cart", done: "Changed the cart", can: "Change the food cart" },
  flush_food_cart: { running: "Emptying the cart", done: "Emptied the cart", can: "Empty the food cart" },
  fetch_food_coupons: { running: "Looking up coupons", done: "Looked up coupons", can: "Look up coupons" },
  apply_food_coupon: { running: "Applying a coupon", done: "Applied a coupon", can: "Apply a coupon" },
  get_food_orders: { running: "Reading your past orders", done: "Read your past orders", can: "Read past orders" },
  track_food_order: { running: "Tracking your order", done: "Tracked your order", can: "Track an order" },
  get_food_order_details: { running: "Reading one order", done: "Read one order", can: "Read one order" },
  search_products: { running: "Searching groceries", done: "Searched groceries", can: "Search groceries" },
  your_go_to_items: { running: "Reading your usual groceries", done: "Read your usual groceries", can: "Read your usual groceries" },
  get_instamart_cart: { running: "Checking the grocery cart", done: "Checked the grocery cart", can: "Read the grocery cart" },
  update_instamart_cart: { running: "Changing the grocery cart", done: "Changed the grocery cart", can: "Change the grocery cart" },
  list_instamart_coupons: { running: "Looking up grocery coupons", done: "Looked up grocery coupons", can: "Look up grocery coupons" },
  search_dineout: { running: "Searching places to eat out", done: "Searched places to eat out", can: "Search places to eat out" },
  get_dineout_locations: { running: "Finding areas to eat out in", done: "Found areas to eat out in", can: "Find areas to eat out in" },
  get_dineout_restaurant: { running: "Reading one restaurant", done: "Read one restaurant", can: "Read one restaurant" },
  get_dineout_slots: { running: "Checking free tables", done: "Checked free tables", can: "Check free tables" }
};

export const WITHHELD_WORDS: Record<string, string> = {
  place_food_order: "Place a food order",
  confirm_order: "Confirm an order",
  checkout: "Check out a grocery cart",
  get_payment_options: "List ways to pay",
  check_payment_status: "Check a payment",
  book_table: "Book a table",
  create_cart: "Start a paid table booking"
};

const quoted = (args: any) => {
  const q = typeof args?.query === "string" ? args.query.trim() : "";
  return q ? ` for “${q}”` : "";
};

/** What a step is doing, or did, in one line. */
export function stepLabel(tool: string, args: any, state: "running" | "done", result?: any): string {
  const words = TOOL_WORDS[tool];
  if (!words) return tool.replace(/_/g, " ");
  if (tool === "search_menu") {
    return state === "done" ? `Searched dishes${quoted(args)} and ranked them` : `Searching dishes${quoted(args)}`;
  }
  if (state === "done" && result?.conflict) {
    return result.current_restaurant ? `Did not add it: the cart is from ${result.current_restaurant}` : "Did not add it";
  }
  return words[state];
}

/** What came back, in a few words, or nothing worth saying. */
export function stepSummary(tool: string, result: any): string | null {
  if (!result || result.success === false) return null;
  if (tool === "search_menu" && Array.isArray(result.items)) {
    const left = Number(result.diet_excluded) || 0;
    const found = `${result.items.length + left} found`;
    return left ? `${found}, ${left} left out` : found;
  }
  if ((tool === "search_restaurants" || tool === "search_dineout") && Array.isArray(result.restaurants)) {
    return `${result.restaurants.length} found`;
  }
  if (tool === "update_food_cart" && Array.isArray(result.items)) {
    const n = result.items.reduce((sum: number, i: any) => sum + (Number(i?.quantity) || 0), 0);
    return `${n} in the cart`;
  }
  return null;
}
