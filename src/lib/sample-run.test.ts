/**
 * Every request on /sample, run through the real `streamText` loop and the
 * app's real tools, for five conditions and three diets.
 *
 * The replies are written by a script, so the risk is a reply that says
 * something the tools didn't. Every number and dish in a reply has to be in a
 * tool result from the same conversation.
 *
 * Run: npm run test:sample-run
 */
import assert from "node:assert";
import { ASKS, nextAsks, topPair, type AskId } from "./sample/asks";
import { EMPTY_CART, type SampleCart, type SampleStore } from "./sample/client";
import { sampleRequest } from "./sample/fetch";
import { SAMPLE_DISHES } from "./sample/menu";
import { sampleProfile, SAMPLE_DIETS, type SampleDetails } from "./sample/person";
import { NO_PAUSE } from "./sample/script";
import type { ConditionId } from "./profile";
import { FORBIDDEN_TOOLS } from "./tools";

// The sample must never reach the network. Any attempt fails the suite.
globalThis.fetch = (() => {
  throw new Error("the sample called fetch");
}) as typeof fetch;

interface Call {
  toolCallId: string;
  toolName: string;
  args: any;
  state: "result";
  result: any;
}
interface Turn {
  calls: Call[];
  text: string;
}

/** A conversation, kept the way useChat keeps it. */
function conversation(details: SampleDetails) {
  let cart: SampleCart = EMPTY_CART;
  const store: SampleStore = { get: () => cart, set: (c) => void (cart = c) };
  const messages: any[] = [];
  const profile = sampleProfile(details);

  async function say(text: string): Promise<Turn> {
    messages.push({ role: "user", content: text });
    const res = await sampleRequest({ profile, store, pace: NO_PAUSE }, "/api/chat", {
      method: "POST",
      body: JSON.stringify({ messages })
    });
    assert.equal(res.status, 200);
    const turn: Turn = { calls: [], text: "" };
    for (const line of (await res.text()).split("\n").filter(Boolean)) {
      const [kind, value] = [line.slice(0, 1), JSON.parse(line.slice(2))];
      assert.notEqual(kind, "3", `the stream carried an error: ${line}`);
      if (kind === "0") turn.text += value;
      if (kind === "9") turn.calls.push({ ...value, state: "result", result: undefined });
      if (kind === "a") turn.calls.find((c) => c.toolCallId === value.toolCallId)!.result = value.result;
    }
    messages.push({ role: "assistant", content: turn.text, toolInvocations: turn.calls });
    return turn;
  }
  return { say, messages, cart: () => cart, ask: (id: AskId) => say(ASKS[id].text) };
}

const tools = (t: Turn) => t.calls.map((c) => c.toolName).join(" > ");

/** Every number and every dish named in the reply must come from the tools. */
function assertGrounded(text: string, messages: any[], where: string, extra: number[] = []) {
  const seen = JSON.stringify(messages.flatMap((m) => m.toolInvocations ?? []).map((c: Call) => c.result));
  const known = new Set([...(seen.match(/\d+(?:\.\d+)?/g) ?? []).map(Number), ...extra]);
  // How many were found, and how many were left out, are counts of the result.
  for (const c of messages.flatMap((m) => m.toolInvocations ?? []) as Call[]) {
    if (Array.isArray(c.result?.items)) known.add(c.result.items.length);
  }
  for (const n of (text.replace(/(\d),(\d)/g, "$1$2").match(/\d+(?:\.\d+)?/g) ?? []).map(Number)) {
    assert.ok(known.has(n), `${where}: the reply says ${n}, which no tool returned.\n  ${text}`);
  }
  for (const d of SAMPLE_DISHES) {
    if (text.includes(d.name)) assert.ok(seen.includes(`"${d.name}"`), `${where}: ${d.name} is in the reply but no result`);
  }
  assert.ok(!/undefined|null|NaN|\[object/.test(text), `${where}: ${text}`);
  assert.ok(!/glucose|glyc[ae]emic|mg\/dL|spike|—/i.test(text), `${where}: old wording in "${text}"`);
}

const CONDITIONS: ConditionId[] = ["general", "pcos", "pcos_ir", "prediabetes", "t2d"];

async function main() {
  for (const condition of CONDITIONS) {
    for (const { value: diet } of SAMPLE_DIETS) {
      for (const avoids of [["Deep fried"], [], ["Deep fried", "White rice", "Maida", "Refined sugar", "Excess dairy"]]) {
        const where = `${condition}/${diet}/${avoids.length} avoided`;
        const c = conversation({ condition, diet, avoids });

        const lunch = await c.ask("lunch");
        assert.equal(tools(lunch), "search_menu", where);
        const items = lunch.calls[0].result.items;
        assert.equal(items.length + (lunch.calls[0].result.diet_excluded ?? 0), 8, `${where}: 8 dishes in, 8 accounted for`);
        if (diet === "Vegan") assert.ok(!/paneer|butter/i.test(items.map((i: any) => i.name).join()), where);
        assert.equal(Boolean(lunch.calls[0].result.diet_check), diet === "Vegan", `${where}: says what a vegan check can't see`);
        assertGrounded(lunch.text, c.messages, where);

        const pair = topPair<any>(items);
        assert.equal(pair.length, 2, `${where}: there are two dishes to offer`);
        assert.ok(lunch.text.includes(pair[0].name) && lunch.text.includes(pair[1].name), where);
        assert.ok(pair.every((d) => !d.avoid_matches.length), `${where}: never offers a dish they avoid`);
        assert.ok(nextAsks(c.messages, { kitchenId: null, dishIds: [] }).includes("addTwo"), where);

        const add = await c.ask("addTwo");
        assert.equal(tools(add), "update_food_cart", where);
        assert.deepEqual(c.cart().lines.map((l) => l.id).sort(), pair.map((d) => d.id).sort(), where);
        const cart = add.calls[0].result;
        assert.equal(cart.bill.to_pay, pair[0].price + pair[1].price + 50, where);
        assertGrounded(add.text, c.messages, where);

        const dosa = await c.ask("dosa");
        assert.equal(tools(dosa), "search_menu > update_food_cart", where);
        assert.equal(dosa.calls[1].result.conflict, "different_restaurant", `${where}: the app's own guard refuses`);
        assert.equal(c.cart().kitchen, "tandoor", `${where}: and the cart is untouched`);
        assert.ok(nextAsks(c.messages, { kitchenId: "sample-tandoor", dishIds: ["x"] })[0] === "replace", where);
        assertGrounded(dosa.text, c.messages, where);

        const replace = await c.ask("replace");
        assert.equal(tools(replace), "flush_food_cart > update_food_cart", where);
        assert.deepEqual(c.cart(), { kitchen: "udupi", lines: [{ id: "sample-masala-dosa", quantity: 1 }] }, where);
        assertGrounded(replace.text, c.messages, where);

        const biryani = await c.ask("biryani");
        const poor = Boolean(biryani.calls[0].result.all_poor_fit);
        assert.equal(tools(biryani), poor ? "search_menu > search_menu" : "search_menu", where);
        if (poor) assert.match(biryani.text, /something easier/, where);
        assertGrounded(biryani.text, c.messages, where);

        const order = await c.ask("order");
        assert.equal(tools(order), "", `${where}: asking to order calls nothing`);
        assertGrounded(order.text, c.messages, where, [12]);
        assert.match(order.text, /12 tools/, `${where}: the count is of the tools really handed over`);
      }
    }
  }

  // The second search happens for some people and not others; both must occur.
  const poorFor = async (condition: ConditionId) => {
    const t = await conversation({ condition, diet: "Vegetarian", avoids: [] }).ask("biryani");
    return Boolean(t.calls[0].result.all_poor_fit);
  };
  assert.equal(await poorFor("general"), false);
  assert.equal(await poorFor("prediabetes"), true);

  // Typed text is a menu search, and says so when it finds nothing.
  {
    const c = conversation({ condition: "prediabetes", diet: "Vegetarian", avoids: [] });
    const none = await c.say("What should I cook tonight?");
    assert.equal(tools(none), "search_menu");
    assert.match(none.text, /no AI model here, so typed text only searches the menu/);
    const hit = await c.say("dosa");
    assert.match(hit.text, /One dish matches\. Masala Dosa is a fair fit/);
    const out = await c.say("chicken");
    assert.match(out.text, /2 dishes matched “chicken”, and your diet rules them all out/);
    const unscored = await c.say("undhiyu");
    assert.match(unscored.text, /Undhiyu has no score/);
    for (const m of c.messages.filter((m) => m.role === "assistant")) assertGrounded(m.content, c.messages, "typed");
  }

  // Requests out of order still end in a sentence, not an error.
  {
    const c = conversation({ condition: "pcos", diet: null, avoids: [] });
    assert.match((await c.ask("addTwo")).text, /Ask for lunch first/);
    const replace = await c.ask("replace");
    assert.equal(tools(replace), "search_menu > flush_food_cart > update_food_cart");
    const dosa = await c.ask("dosa");
    assert.match(dosa.text, /^Added Masala Dosa\./, "same kitchen: no conflict");
    assert.equal(c.cart().lines[0].quantity, 2);
  }

  // A dish added by hand from another kitchen, then "add those two": refused, and
  // the offer to add the dosa does not appear, because it wasn't asked for.
  {
    const c = conversation({ condition: "t2d", diet: null, avoids: [] });
    await c.ask("lunch");
    await c.ask("replace");
    await c.ask("lunch");
    const two = await c.ask("addTwo");
    assert.match(two.text, /^I have not added them\./);
    assert.ok(!nextAsks(c.messages, { kitchenId: "sample-udupi", dishIds: ["sample-masala-dosa"] }).includes("replace"));
  }

  // The tools the script is handed are the agent's own, and none can order.
  {
    const c = conversation({ condition: "general", diet: null, avoids: [] });
    await c.ask("order");
    const text = c.messages[1].content;
    for (const bad of FORBIDDEN_TOOLS) assert.ok(!text.includes(bad), bad);
  }

  console.log("sample-run: all checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
