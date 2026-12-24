/**
 * The landing page shows one list in two orders. It must be the same list the
 * sample's agent gets when it searches for lunch, for every choice a visitor
 * can make, and the sentence under it must be true.
 *
 * Run: npm run test:two-orders
 */
import assert from "node:assert";
import { buildToolset } from "./tools";
import { SAMPLE_AVOIDS, SAMPLE_DIETS, sampleProfile, type SampleDetails } from "./sample/person";
import { EMPTY_CART, sampleClient, sampleMemory } from "./sample/client";
import { lunchOrders } from "./sample/two-orders";
import { CONDITIONS } from "./profile";

const store = { get: () => EMPTY_CART, set: () => {} };
const opts = { toolCallId: "t", messages: [] } as any;

async function main() {
  const avoidSets: string[][] = [[]];
  for (const a of SAMPLE_AVOIDS) avoidSets.push(...avoidSets.map((s) => [...s, a]));
  assert.equal(avoidSets.length, 32);

  let compared = 0;
  for (const { value: diet } of SAMPLE_DIETS) {
    for (const avoids of avoidSets) {
      const orders = new Set<string>();
      for (const { id: condition } of CONDITIONS) {
        const details: SampleDetails = { condition, diet, avoids };
        const { listed, ranked, leftOut } = lunchOrders(details);

        const tools = buildToolset(sampleProfile(details), sampleClient(store), null, null, sampleMemory(store)) as any;
        const run = await tools.search_menu.execute({ addressId: "sample-address", query: "lunch" }, opts);
        const pick = (i: any) => [i.name, i.listed_at, i.glycemic?.verdict, i.glycemic?.carbs_g, i.glycemic?.match_score];
        assert.deepEqual(ranked.map(pick), run.items.map(pick), `${condition}, ${diet}, ${avoids}: same dishes, order and figures`);
        assert.equal(leftOut.length, run.diet_excluded ?? 0);

        assert.equal(listed.length, 8);
        assert.deepEqual(
          [...ranked, ...leftOut].map((d) => d.id).sort(),
          listed.map((d) => d.id).sort(),
          "every dish on the left is somewhere on the right"
        );
        for (const d of leftOut) assert.ok(d.reason, `${d.name} says why it is left out`);
        orders.add(ranked.map((d) => d.name).join());
        compared++;
      }
      // "The condition sets how strictly a dish is judged; diet and foods to
      // avoid change the order." If this ever fails, that sentence must change.
      assert.equal(orders.size, 1, `${diet}, ${avoids}: changing only the condition keeps the order`);
    }
  }
  const order = (d: SampleDetails) => lunchOrders(d).ranked.map((x) => x.name).join();
  const base: SampleDetails = { condition: "prediabetes", diet: "Vegetarian", avoids: ["Deep fried"] };
  assert.notEqual(order(base), order({ ...base, diet: "Vegan" }), "diet changes the list");
  assert.notEqual(order(base), order({ ...base, avoids: ["Excess dairy"] }), "a food to avoid changes the order");
  console.log(`two-orders: landing list equals the agent's lunch search for all ${compared} choices`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
