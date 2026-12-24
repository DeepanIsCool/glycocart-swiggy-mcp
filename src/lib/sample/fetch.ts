import { convertToCoreMessages, streamText } from "ai";
import { buildCartTools } from "../cart-tools";
import { sanitizeHistory, slimToolResults } from "../chat-history";
import type { UserProfile } from "../profile";
import { buildToolset } from "../tools";
import { sampleClient, sampleMemory, type SampleStore } from "./client";
import { SAMPLE_DISHES } from "./menu";
import { READING_PACE, scriptedModel, type Pace } from "./script";

/**
 * What /sample uses in place of `fetch`.
 *
 * It runs the signed-in app's own agent loop, tools, ranking and cart rules in
 * the browser. Two things are swapped: the model (a script) and Swiggy (a
 * made-up menu). It never calls the network: a path it doesn't know gets a
 * local 404.
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const opts = { toolCallId: "ui", messages: [] };

export async function sampleRequest(
  { profile, store, pace = READING_PACE }: { profile: UserProfile; store: SampleStore; pace?: Pace },
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const path = new URL(url, "http://sample.invalid").pathname;
  const method = (init?.method ?? "GET").toUpperCase();
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
  const client = sampleClient(store);

  if (path === "/api/chat" && method === "POST") {
    const result = streamText({
      model: scriptedModel(pace),
      messages: convertToCoreMessages(slimToolResults(sanitizeHistory(body.messages)) as any),
      tools: buildToolset(profile, client, null, null, sampleMemory(store)),
      maxSteps: 6,
      abortSignal: init?.signal ?? undefined
    });
    return result.toDataStreamResponse({ getErrorMessage: () => "The sample stopped. Start over to try again." });
  }

  if (path === "/api/cart") {
    const tools = buildCartTools(client, profile, sampleMemory(store));
    if (method === "GET") return json(await tools.get_food_cart.execute({}, opts));
    if (method === "DELETE") return json(await tools.flush_food_cart.execute({}, opts));
    if (method === "POST" && SAMPLE_DISHES.some((d) => d.id === body.menuItemId)) {
      return json(
        await tools.update_food_cart.execute(
          {
            restaurantId: String(body.restaurantId),
            restaurantName: String(body.restaurantName),
            cartItems: [{ menu_item_id: body.menuItemId, quantity: Number(body.quantity) || 0 }],
            mode: body.mode === "add" ? "add" : "set"
          },
          opts
        )
      );
    }
    return json({ error: "Invalid cart request." }, 400);
  }

  return json({ error: "Not in the sample." }, 404);
}
