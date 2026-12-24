/**
 * The requests /sample can carry out, and which ones to offer next. Kept apart
 * from the script so the page can draw its buttons before the agent's code has
 * been downloaded.
 */

export type AskId = "lunch" | "addTwo" | "biryani" | "dosa" | "replace" | "order";

export const ASKS: Record<AskId, { label: string; text: string }> = {
  lunch: { label: "Best lunch for me", text: "What's the best lunch for me here?" },
  addTwo: { label: "Add those two to the cart", text: "Add those two to the cart" },
  dosa: { label: "Add a dosa from another kitchen", text: "Add a dosa from another kitchen" },
  replace: { label: "Empty the cart and add the dosa", text: "Yes, empty the cart and add the dosa" },
  biryani: { label: "Find me a biryani", text: "Find me a biryani" },
  order: { label: "Order it for me", text: "Order it for me" }
};

export function askFor(text: string): AskId | null {
  const t = text.trim();
  return (Object.keys(ASKS) as AskId[]).find((id) => ASKS[id].text === t) ?? null;
}

interface Offerable {
  id?: string;
  name: string;
  restaurant_id?: string;
  glycemic?: unknown;
  avoid_matches?: string[];
}

/**
 * The best two dishes that can share a cart: the first scored dish that is not
 * on the avoid list, and the next one like it from the same kitchen.
 */
export function topPair<T extends Offerable>(items: T[]): T[] {
  const clean = items.filter((i) => i.glycemic && i.id && !i.avoid_matches?.length);
  const first = clean[0];
  if (!first) return [];
  const second = clean.slice(1).find((i) => i.restaurant_id === first.restaurant_id);
  return second ? [first, second] : [first];
}

interface UiMessage {
  role: string;
  content?: string;
  toolInvocations?: { toolName: string; state: string; args?: any; result?: any }[];
}

const isLunch = (args: any) => String(args?.query ?? "").trim().toLowerCase() === "lunch";

/**
 * What to offer after the latest reply. "Add those two" only while the last
 * reply was the one that offered them, "Empty the cart" only right after the
 * agent asked whether it may.
 */
export function nextAsks(messages: UiMessage[], cart: { kitchenId: string | null; dishIds: string[] }): AskId[] {
  const lastUser = messages.map((m) => m.role).lastIndexOf("user");
  if (lastUser < 0) return ["lunch", "biryani", "order"];
  const asked = askFor(String(messages[lastUser].content ?? ""));
  const calls = messages.slice(lastUser + 1).flatMap((m) => m.toolInvocations ?? []).filter((t) => t.state === "result");
  const conflict = asked === "dosa" && calls.some((t) => t.result?.conflict);
  const lunch = [...calls].reverse().find((t) => t.toolName === "search_menu" && isLunch(t.args));
  const pair = lunch ? topPair<Offerable>(lunch.result?.items ?? []) : [];

  const out: AskId[] = [];
  if (conflict) out.push("replace");
  if (pair.length === 2 && !pair.every((d) => cart.dishIds.includes(String(d.id)))) out.push("addTwo");
  if (!conflict && cart.dishIds.length > 0 && cart.kitchenId !== "sample-udupi") out.push("dosa");
  out.push("biryani", "order");
  if (!lunch) out.push("lunch");
  return out.filter((id) => id !== asked).slice(0, 4);
}
