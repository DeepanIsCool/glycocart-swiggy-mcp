import type { LanguageModelV1, LanguageModelV1StreamPart } from "ai";
import { FIT, listWords, type Verdict } from "../fit-words";
import { FORBIDDEN_TOOLS } from "../tools";
import { formatINR } from "../utils";
import { askFor, topPair } from "./asks";

/**
 * The script that stands in for the AI model on /sample.
 *
 * It is handed to the same `streamText` loop the signed-in chat uses. For each
 * request it asks for a tool, waits for the app's real tool to answer, and
 * writes its reply out of that answer. No dish, price or gram is written here:
 * everything in a reply is read from a tool result, so the text cannot disagree
 * with the list drawn above it.
 */

export interface Pace {
  /** Before a tool call or the first word of a reply. */
  think: number;
  /** Between words. */
  word: number;
}

/** Slow enough to see each step happen. */
export const READING_PACE: Pace = { think: 550, word: 26 };
export const NO_PAUSE: Pace = { think: 0, word: 0 };

interface Result {
  tool: string;
  result: any;
}

type Step = { call: string; args: Record<string, unknown> } | { say: string };

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fit = (d: any) => FIT[d.glycemic.verdict as Verdict].label.toLowerCase();
const about = (d: any) => {
  const g = d.glycemic;
  return `about ${g.carbs_g} g of carbs and ${g.protein_g >= 20 ? `${g.protein_g} g of protein` : `${g.fiber_g} g of fibre`}`;
};
const failure = (r: any): string | null =>
  r?.success === false && !r?.conflict ? `That didn't go through. ${r?.error?.message ?? "The sample returned nothing."}` : null;

function noScore(items: any[]): string {
  const names = items.filter((i) => !i.glycemic).map((i) => i.name);
  if (!names.length) return "";
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return names.length === 1
    ? `${list} has no score, because its name is not in the food tables.`
    : `${list} have no score, because their names are not in the food tables.`;
}

const leftOut = (n: number) => (n ? `${count(n, "dish was", "dishes were")} left out for your diet.` : "");
const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

function describeCart(cart: any): string {
  const names = cart.items.map((i: any) => (i.quantity > 1 ? `${i.quantity} x ${i.name}` : i.name));
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const g = cart.glucose;
  return join(
    `The cart now holds ${list} from ${cart.restaurant?.name}, ${formatINR(cart.bill?.to_pay ?? 0)} to pay.`,
    g?.scored_items ? `That is about ${g.total_carbs_g} g of carbs, against roughly ${g.day_carbs_g} g for your day.` : ""
  );
}

function sayLunch(r: any): string {
  const items: any[] = r.items ?? [];
  const [first, second] = topPair(items);
  if (!first) {
    return join(
      items.some((i) => i.glycemic)
        ? "Every dish I could score here is on your avoid list, so I would not pick one."
        : "Nothing here could be scored for you.",
      leftOut(r.diet_excluded)
    );
  }
  return join(
    `${first.name} comes first for you, a ${fit(first)}: ${about(first)}.`,
    noScore(items),
    leftOut(r.diet_excluded),
    second ? `${second.name} is next from the same kitchen. Shall I add both to the cart?` : ""
  );
}

function sayBiryani(first: any, easier: any | null): string {
  const items: any[] = first.items ?? [];
  if (!items.length) return sayNoMatch("biryani", first);
  if (!easier) {
    const top = items[0];
    return join(
      items.length === 1
        ? `There is one biryani here, ${top.name}, and it is a ${fit(top)} for you: ${about(top)}.`
        : `Of ${count(items.length, "biryani")} here, ${top.name} suits you best, and it is a ${fit(top)}: ${about(top)}.`,
      top.avoid_matches?.length ? `It is on your avoid list for ${listWords(top.avoid_matches)}.` : "",
      leftOut(first.diet_excluded)
    );
  }
  const alt = topPair(easier.items ?? [])[0] as any;
  return join(
    items.length === 1
      ? `The one biryani here is a poor fit for you, at about ${items[0].glycemic.carbs_g} g of carbs.`
      : `${items.length === 2 ? "Both biryanis" : `All ${items.length} biryanis`} here are a poor fit for you: ${items[0].name}, the closest, has about ${items[0].glycemic.carbs_g} g of carbs.`,
    alt
      ? `So I looked for something easier. ${alt.name} is a ${fit(alt)}: ${about(alt)}.`
      : "I looked for something easier and found nothing on this menu.",
    leftOut(first.diet_excluded)
  );
}

const held = (cart: any) =>
  `The cart holds dishes from ${cart.current_restaurant}, and a Swiggy cart takes one restaurant at a time: adding from another empties it without a warning.`;

function sayDosa(dosa: any, cart: any): string {
  if (!cart.conflict) return `Added ${dosa.name}. ${describeCart(cart)}`;
  return join(
    `I have not added it. ${held(cart)}`,
    dosa.glycemic?.verdict === "poor" ? `${dosa.name} is also a poor fit for you.` : "",
    "Shall I empty the cart and add the dosa?"
  );
}

function sayNoMatch(query: string, r: any): string {
  const n = Number(r?.diet_excluded) || 0;
  if (n) return `${count(n, "dish", "dishes")} matched “${query}”, and your diet rules ${n === 1 ? "it" : "them all"} out.`;
  return `Nothing on this sample menu matches “${query}”. There is no AI model here, so typed text only searches the menu. Try biryani, dosa or paneer.`;
}

function saySearch(query: string, r: any): string {
  const items: any[] = r.items ?? [];
  if (!items.length) return sayNoMatch(query, r);
  const top = items[0];
  return join(
    items.length === 1 ? "One dish matches." : `${items.length} dishes match “${query}”.`,
    top.glycemic
      ? `${top.name} ${items.length === 1 ? "is" : "suits you best,"} a ${fit(top)}: ${about(top)}.`
      : `${top.name} has no score, because its name is not in the food tables.`,
    top.avoid_matches?.length ? `It is on your avoid list for ${listWords(top.avoid_matches)}.` : "",
    top.glycemic ? noScore(items) : "",
    leftOut(r.diet_excluded)
  );
}

/** The next move, from the request, what this turn's tools returned, and what earlier turns' did. */
export function nextStep(ask: string, here: Result[], before: Result[], tools: string[]): Step {
  const search = (query: string): Step => ({ call: "search_menu", args: { addressId: "sample-address", query } });
  const add = (dishes: any[]): Step => ({
    call: "update_food_cart",
    args: {
      restaurantId: dishes[0].restaurant_id,
      restaurantName: dishes[0].restaurant_name,
      cartItems: dishes.map((d) => ({ menu_item_id: d.id, quantity: 1 })),
      mode: "add"
    }
  });
  const last = here[here.length - 1]?.result;
  const failed = failure(last);
  if (failed) return { say: failed };
  const searches = (rs: Result[]) => rs.filter((r) => r.tool === "search_menu").map((r) => r.result);
  const dosaIn = (rs: Result[]) =>
    searches(rs)
      .flatMap((r) => r?.items ?? [])
      .find((i: any) => /\bdosa\b/i.test(i.name));

  switch (askFor(ask)) {
    case "lunch":
      return here.length ? { say: sayLunch(last) } : search("lunch");

    case "addTwo": {
      if (here.length) {
        return {
          say: last.conflict
            ? `I have not added them. ${held(last)} Empty the cart first, then ask me again.`
            : `Added. ${describeCart(last)} You check out in Swiggy yourself.`
        };
      }
      const offered = searches(before).map((r) => topPair(r?.items ?? [])).filter((p) => p.length === 2);
      const pair = offered[offered.length - 1];
      return pair ? add(pair) : { say: "Ask for lunch first, and I will have two dishes to add." };
    }

    case "biryani": {
      if (!here.length) return search("biryani");
      const first = here[0].result;
      if (here.length === 1 && first.all_poor_fit) return search("khichdi");
      return { say: sayBiryani(first, here[1]?.result ?? null) };
    }

    case "dosa": {
      if (!here.length) return search("dosa");
      const dosa = dosaIn(here);
      if (!dosa) return { say: sayNoMatch("dosa", here[0].result) };
      return here.length === 1 ? add([dosa]) : { say: sayDosa(dosa, last) };
    }

    case "replace": {
      const dosa = dosaIn(here) ?? dosaIn(before);
      if (!dosa) return here.length ? { say: sayNoMatch("dosa", last) } : search("dosa");
      const did = here.map((r) => r.tool);
      if (!did.includes("flush_food_cart")) return { call: "flush_food_cart", args: {} };
      return did.includes("update_food_cart") ? { say: `Done. ${describeCart(last)}` } : add([dosa]);
    }

    case "order": {
      const able = tools.filter((t) => (FORBIDDEN_TOOLS as readonly string[]).includes(t));
      return {
        say: able.length
          ? `I was given ${able.join(" and ")}, which should not have happened. I will not use it.`
          : `I can't order it. I was given ${tools.length} tools, and not one of them places an order or takes a payment. The cart is as far as I go. With an account, you check out in Swiggy yourself.`
      };
    }

    default:
      return here.length ? { say: saySearch(ask, last) } : search(ask);
  }
}

const textOf = (content: any): string =>
  typeof content === "string"
    ? content
    : content.filter((p: any) => p.type === "text").map((p: any) => p.text).join("");

export function scriptedModel(pace: Pace = READING_PACE): LanguageModelV1 {
  let calls = 0;
  return {
    specificationVersion: "v1",
    provider: "sample",
    modelId: "script",
    defaultObjectGenerationMode: undefined,
    async doGenerate() {
      throw new Error("The sample script only streams.");
    },
    async doStream({ prompt, mode, abortSignal }) {
      const lastUser = prompt.map((m) => m.role).lastIndexOf("user");
      const results = (from: number, to?: number): Result[] =>
        prompt
          .slice(from, to)
          .flatMap((m) => (m.role === "tool" ? m.content : []))
          .map((r) => ({ tool: r.toolName, result: r.result }));
      const tools = mode.type === "regular" ? (mode.tools ?? []).map((t) => t.name) : [];
      const step = nextStep(
        textOf(prompt[lastUser]?.content ?? "").trim(),
        results(lastUser + 1),
        results(0, Math.max(0, lastUser)),
        tools
      );

      const usage = { promptTokens: 0, completionTokens: 0 };
      const parts: { wait: number; part: LanguageModelV1StreamPart }[] =
        "call" in step
          ? [
              {
                wait: pace.think,
                part: {
                  type: "tool-call",
                  toolCallType: "function",
                  toolCallId: `sample-${Date.now().toString(36)}-${++calls}`,
                  toolName: step.call,
                  args: JSON.stringify(step.args)
                }
              },
              // Held a moment, so the step is seen running before its result lands.
              { wait: pace.think, part: { type: "finish", finishReason: "tool-calls", usage } }
            ]
          : [
              ...step.say.split(/(?<=\s)/).map((word, i) => ({
                wait: i ? pace.word : pace.think,
                part: { type: "text-delta", textDelta: word } as LanguageModelV1StreamPart
              })),
              { wait: 0, part: { type: "finish", finishReason: "stop", usage } }
            ];

      const stream = new ReadableStream<LanguageModelV1StreamPart>({
        async pull(controller) {
          const next = parts.shift();
          if (!next || abortSignal?.aborted) return controller.close();
          if (next.wait) await new Promise((r) => setTimeout(r, next.wait));
          controller.enqueue(next.part);
        }
      });
      return { stream, rawCall: { rawPrompt: null, rawSettings: {} } };
    }
  };
}
