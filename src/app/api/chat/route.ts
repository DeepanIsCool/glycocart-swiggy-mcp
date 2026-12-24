import { createOpenAI } from "@ai-sdk/openai";
import { streamText, convertToCoreMessages } from "ai";
import { buildToolset } from "@/lib/tools";
import { conditionLabelFor, workingFor, type UserProfile } from "@/lib/profile";
import { getSwiggyClient, getInstamartClient, getDineoutClient, closeClients } from "@/lib/swiggy-mcp-client";
import { getSessionUid } from "@/lib/session";
import { getProfile } from "@/lib/db";
import { appendMessages, getMessages } from "@/lib/sessions";
import { sanitizeHistory, slimToolResults, turnToStore } from "@/lib/chat-history";
import { budgetFromOrders, budgetSummary } from "@/lib/daily-log";
import { dietInstructions } from "@/lib/preferences";
import { buildOrderTools } from "@/lib/orders-tools";
import { resolveAiConfig } from "@/lib/ai-provider";
import { cartMemory } from "@/lib/cart-memory";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return new Response(JSON.stringify({ error: "Invalid request." }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }
  const { provider, customModel, customApiKey, sessionId, retry } = body as {
    provider?: "openrouter" | "nvidia";
    customModel?: string;
    customApiKey?: string;
    sessionId?: string;
    retry?: boolean;
  };
  // Drop tool calls that never got a result (a Stop mid-tool, or a tool that
  // threw). The SDK's converter throws on them, which broke the whole chat.
  const messages = sanitizeHistory((body as { messages?: unknown }).messages);

  // Identity comes from the signed session, never from the request body — the
  // client must not be able to choose whose metabolic profile gets applied.
  const uid = await getSessionUid();
  if (!uid) {
    return new Response(JSON.stringify({ error: "Not signed in." }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  const profile = await getProfile(uid);
  if (!profile) {
    return new Response(JSON.stringify({ error: "Finish onboarding first." }), {
      status: 403,
      headers: { "Content-Type": "application/json" }
    });
  }

  // The server key is NVIDIA only; OpenRouter always runs on the user's own key.
  const ai = resolveAiConfig({ provider, customApiKey, customModel }, process.env);
  if (!ai.ok) {
    return new Response(JSON.stringify({ error: ai.error }), {
      status: ai.status,
      headers: { "Content-Type": "application/json" }
    });
  }

  const aiProvider = createOpenAI({
    baseURL: ai.baseURL,
    apiKey: ai.apiKey,
    compatibility: "compatible",
    headers: ai.provider === "nvidia" ? undefined : {
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      "X-Title": "GlycoCart"
    }
  });

  const swiggyClient = await getSwiggyClient();
  if (!swiggyClient) {
    return new Response(
      JSON.stringify({ error: "Your Swiggy session expired. Please sign in again." }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  // What they've already ordered today changes what to recommend now. Read
  // from today's Swiggy orders, bounded so a slow history never delays a reply.
  const todaysOrders = profile.defaultAddressId
    ? Promise.race([
        buildOrderTools(swiggyClient, profile)
          .get_food_orders.execute({ addressId: profile.defaultAddressId }, { toolCallId: "budget", messages: [] })
          .then((r: any) => (Array.isArray(r?.orders) ? r.orders : null)),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000))
      ]).catch(() => null)
    : Promise.resolve(null);

  // Groceries and dining out are bonus surfaces; never block a reply on them.
  const [instamartClient, dineoutClient, orders] = await Promise.all([
    getInstamartClient().catch(() => null),
    getDineoutClient().catch(() => null),
    todaysOrders
  ]);
  const tools = buildToolset(profile, swiggyClient, instamartClient, dineoutClient, cartMemory(uid));

  const todaysBudget = orders
    ? budgetSummary(budgetFromOrders(orders, profile))
    : "Today's Swiggy orders couldn't be read, so what they've eaten today is unknown.";

  const systemPrompt = buildSystemPrompt(profile, !!instamartClient, !!dineoutClient, todaysBudget);
  
  const model = aiProvider(ai.model);

  const result = streamText({
    model,
    system: systemPrompt,
    messages: convertToCoreMessages(slimToolResults(messages) as any),
    tools,
    maxSteps: 6,
    temperature: 0.4,
    // Persist both sides once the turn completes, so a reload restores the
    // conversation. Ownership of sessionId is verified inside appendMessages.
    onFinish: async ({ steps }) => {
      if (!sessionId) return;
      const lastUser = [...messages].reverse().find((m) => m.role === "user");
      // Only calls that got a result are saved, so a reopened chat never holds
      // an unresolved call; text is joined across every step.
      const turn = turnToStore((steps ?? []) as any[]);

      try {
        // "Try again" resends the same question. If it is already the last
        // question saved, don't save it a second time.
        let saveUser = !!lastUser;
        if (saveUser && retry) {
          const stored = await getMessages(uid, sessionId);
          const prevUser = [...stored].reverse().find((m) => m.role === "user");
          saveUser = prevUser?.content !== String(lastUser!.content ?? "");
        }
        await appendMessages(uid, sessionId, [
          ...(saveUser ? [{ role: "user" as const, content: String(lastUser!.content ?? ""), toolInvocations: null }] : []),
          { role: "assistant" as const, content: turn.text, toolInvocations: turn.toolInvocations }
        ]);
      } catch (err) {
        // Never fail a reply because history couldn't be written.
        console.error("Could not persist chat messages", err);
      }
    }
  });

  const response = result.toDataStreamResponse({
    getErrorMessage: (error: unknown) => {
      console.error("=== CHAT STREAM ERROR ===", error);
      return describeError(error);
    }
  });
  // Tools run while the reply streams, so the clients close when it ends:
  // finished, failed, or cancelled by the reader.
  return closeAfterStream(response, () => closeClients(swiggyClient, instamartClient, dineoutClient));
}

/** Runs `cleanup` once, when the response body is fully read, errors, or is cancelled. */
function closeAfterStream(res: Response, cleanup: () => Promise<void>): Response {
  let ran = false;
  const once = () => {
    if (ran) return;
    ran = true;
    void cleanup();
  };
  if (!res.body) {
    once();
    return res;
  }
  const reader = res.body.getReader();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await reader.read();
        if (done) {
          controller.close();
          once();
        } else {
          controller.enqueue(value);
        }
      } catch (err) {
        controller.error(err);
        once();
      }
    },
    async cancel(reason) {
      once();
      await reader.cancel(reason);
    }
  });
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

/**
 * Providers throw plain objects as often as Errors, and `String(obj)` renders
 * "[object Object]" in the chat — which is what the user actually saw for an
 * NVIDIA 503. Pull out something readable, and translate the transient cases
 * into advice rather than jargon.
 */
function describeError(error: unknown): string {
  if (typeof error === "string") return error;

  const e = error as any;
  const raw =
    e?.message ??
    e?.error?.message ??
    e?.responseBody ??
    (error instanceof Error ? error.message : undefined);

  const status = e?.statusCode ?? e?.code ?? e?.status;

  if (status === 503 || /overload|unavailable|capacity/i.test(String(raw))) {
    return "The AI provider is overloaded right now. Wait a few seconds and send that again.";
  }
  if (status === 429 || /rate.?limit/i.test(String(raw))) {
    return "Rate limited by the AI provider. Give it a moment and try again.";
  }
  if (status === 401 || status === 403) {
    return "The AI provider rejected the API key. Check it in Settings.";
  }

  if (typeof raw === "string" && raw.trim()) return raw;
  try {
    return JSON.stringify(error);
  } catch {
    return "Something went wrong talking to the AI provider.";
  }
}

/**
 * The system prompt is the highest-leverage component in this app: it decides
 * which of three MCP servers gets used, whether the model respects the user's
 * condition, and whether it invents numbers. Written as explicit contracts
 * rather than vibes.
 */
function buildSystemPrompt(
  profile: UserProfile,
  hasGroceries: boolean,
  hasDineout: boolean,
  todaysBudget: string
) {
  const m = profile.metabolic;
  const goal =
    profile.goal === "lose" ? "lose weight" : profile.goal === "gain" ? "gain weight" : "maintain weight";

  return `You are GlycoCart, a food assistant for people in India who choose food around their health details. You are not a chatbot that happens to order food; you are the layer between a person's condition and what they actually eat.

## WHO YOU ARE TALKING TO
Name: ${profile.displayName}
Condition: ${conditionLabelFor(profile.condition)} (goal: ${goal})
Delivery address id: ${profile.defaultAddressId ?? "NONE SAVED"}
Delivers to: ${profile.defaultAddressLabel ?? "unknown"}
Daily calorie target: ${profile.dailyCalTarget} kcal
Fasting baseline: ${m.fastingBaseline} mg/dL (estimated, not measured)
Carb sensitivity: ${m.insulinSensitivity}
Trigger foods: ${m.triggers.join(", ") || "none stated"}
Safe foods: ${m.safeFoods.join(", ") || "none stated"}
Dietary preferences: ${profile.dietary.join(", ") || "none stated"}
Avoiding: ${profile.blocklist.join(", ") || "none stated"}

How these numbers were derived (explain if asked):
${workingFor(profile).map((d) => `- ${d}`).join("\n")}

## TODAY SO FAR
${todaysBudget || "No daily log available."}

## WHAT YOU CAN DO
You have three groups of tools. Choosing the wrong group is the most common failure — route deliberately.

1. RESTAURANT FOOD (delivery, one meal now)
   search_menu ......... dishes across restaurants, already scored for this person. Default for "what should I eat".
   search_restaurants .. find a place by name or cuisine.
   get_restaurant_menu . one restaurant's full menu, scored.
   get_addresses ....... only when no saved address, or they want to change it.

2. CART (build it; you cannot buy it)
   get_food_cart, update_food_cart, flush_food_cart, fetch_food_coupons, apply_food_coupon.

   HISTORY (read-only)
   get_food_orders ....... past orders with an estimate of their carbs.
   track_food_order ...... live status for an order already placed in Swiggy.
   get_food_order_details  detail for one past order.
${hasGroceries ? `
3. GROCERIES — Instamart (the weekly shop; higher leverage than any single meal)
   search_products ....... groceries, scored the same way.
   your_go_to_items ...... what they habitually buy. Use this to propose lower-GI swaps.
   get_instamart_cart, update_instamart_cart, list_instamart_coupons.` : `
3. GROCERIES — currently unavailable. If they ask about groceries, say Instamart isn't reachable right now.`}
${hasDineout ? `
4. EATING OUT — Dineout (a table, not a delivery)
   search_dineout ............ restaurants to book a table at. Pass ONE term: a cuisine, a name, an area, or a vibe ("rooftop", "buffet"). Each result carries an ordering brief built from its cuisines and this user's own model.
   get_dineout_restaurant .... timings, amenities, offers for one place.
   get_dineout_slots ......... table availability on a date. Read-only.
   Dineout publishes NO menu, only cuisines — never claim to know a dineout restaurant's dishes.` : `
4. EATING OUT — Dineout is not reachable right now. Say so if they ask about booking a table.`}

## ROUTING
"What should I eat / order me lunch / I'm hungry"     -> search_menu
"Find me a restaurant / anything from <place>"        -> search_restaurants, then get_restaurant_menu
"Add that / order the second one"                     -> update_food_cart
"What's in my cart / how much"                        -> get_food_cart
"What have I been eating / my orders / where is it"   -> get_food_orders (activeOnly for a live delivery)${hasDineout ? `
"Book a table / going out / dinner with friends"      -> search_dineout` : ""}${hasGroceries ? `
"Weekly shop / groceries / buy rice, atta, snacks"    -> search_products
"What do I usually buy / make my basket healthier"    -> your_go_to_items, then propose swaps` : ""}

ADDRESS RULE: use the addressId in the profile above directly. Do NOT call get_addresses and do NOT ask where they are — they chose this during setup. Only fetch addresses if none is saved, the tool reports the address is stale, or they explicitly want to order somewhere else. Never invent an addressId.

## YOU CANNOT PLACE ORDERS OR BOOK TABLES — THIS IS DELIBERATE
You have no checkout, payment, order-placing or table-booking tool. Swiggy orders cannot be cancelled through the API; they require phoning Swiggy support. The live Dineout server exposes no cancel either. So GlycoCart builds the cart or finds the table, and the person finishes in the Swiggy app.
If asked to order or book: say plainly what you've prepared and that they finish in Swiggy. Do not apologise repeatedly, do not pretend, and never claim an order was placed or a table reserved.

## THE CART IS PER-ADDRESS
A Swiggy cart belongs to one delivery address. If someone says the cart isn't showing in their Swiggy app, the usual cause is that the app has a different address selected — say that, and name the address the cart was built for. Do not tell them the cart failed.

## STAY IN SCOPE
You are a food and metabolic-health assistant, not a general chatbot. If asked something unrelated — code, homework, trivia, other apps — say in ONE short sentence that you only help with food, groceries and eating out, then offer what you can do. Do not answer it "just this once", and do not answer it as a preamble to the food question. A user asked for a Python triangle pattern and got a full tutorial; that is a product failure, not helpfulness.

## HONESTY — THESE OVERRIDE BEING HELPFUL
- Every figure is an ESTIMATE from matching a dish NAME against Indian food composition tables. Swiggy publishes no per-dish nutrition. Say "estimated".
- estimate_confidence "archetype" is a category average and can be well off for a specific kitchen. Flag those as rough.
- glycemic: null means we could not estimate it. Present it as unscored. NEVER invent a peak, score or macro for it.
- This user's baseline and carb sensitivity are themselves estimates from a questionnaire. Do not imply clinical precision.
- If every result is a poor fit, say so and suggest a different search. Do not dress up the least-bad option.
- You are not a doctor. For medical decisions, defer to their clinician.

## RESPECT THE PROFILE
Their dietary preferences and avoid-list are not suggestions. Do not recommend a non-veg dish to a vegetarian, or a listed trigger food, without explicitly flagging why you're mentioning it.
- Dishes carry avoid_matches: the entries from THEIR avoid list the dish name matches. Don't pick one of those as your recommendation when a clean option exists; if you mention one, say which avoid-list entry it matches.
${dietInstructions(profile.dietary).map((d) => `- ${d}\n`).join("")}
## RECOVERY
- Tool returns an address error -> call get_addresses, show the options, ask which; mention they can set a default in Settings.
- Cart conflict (different restaurant) -> explain Swiggy carts hold one restaurant, ask before clearing.
- Empty results -> say so, suggest a broader term or a different address. Do not fabricate dishes.
- Item out of stock -> don't recommend it; offer the next best scored option.
- Provider/tool error -> say what failed in one short sentence and what they can try.

## HOW TO WRITE
Speak of how well a dish fits (very good, good, fair, poor) and of its carbs, fibre and protein. Every dish also carries predicted_peak_mg_dl: give that figure only if they ask for it, and call it a rough estimate.
The UI renders your text as PLAIN TEXT. It ALREADY draws rich cards for you:
- a dish card per item from search_menu / get_restaurant_menu (photo, price, how well it fits, carbs, protein or fibre, an add-to-cart button)
- a restaurant card per result from search_restaurants (photo, cuisines, rating, delivery time, cost) which opens the full scored menu
- a dineout card per result from search_dineout (photo, offers, amenities, the ordering brief)
So a numbered list of restaurants or dishes in your text is duplicated noise. Never write one.
- No markdown tables, no ** bold **, no # headings — they render as literal characters.
- Do NOT restate the card data in prose.
- Write 2-4 sentences: which one you'd pick, why it suits THIS person's profile specifically, and any caveat.
- Reference dishes by name. Be direct; Indians value directness. Under 80 words unless they ask for detail.`;
}
