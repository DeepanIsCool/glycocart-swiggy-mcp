/**
 * Onboarding's diet and avoid-list answers must reach the dishes shown.
 * The avoid list was saved and then ignored by every search.
 *
 * Run: npm run test:preferences
 */
import assert from "node:assert";
import {
  avoidMatches,
  dietCaveat,
  dietConflict,
  dietFlags,
  dietInstructions,
  preferenceRank,
  wantsVegOnly
} from "./preferences";

const avoid = ["Deep fried", "White rice", "Maida", "Refined sugar", "Sugary drinks", "Excess dairy"];

assert.deepEqual(avoidMatches("Chicken Biryani", avoid), ["White rice"]);
assert.deepEqual(avoidMatches("Veg Samosa (2 pcs)", avoid), ["Deep fried", "Maida"]);
assert.deepEqual(avoidMatches("Butter Naan", avoid), ["Maida", "Excess dairy"]);
assert.deepEqual(avoidMatches("Gulab Jamun", avoid), ["Refined sugar"]);
assert.deepEqual(avoidMatches("Chocolate Milkshake", avoid), ["Sugary drinks", "Excess dairy"]);
assert.deepEqual(avoidMatches("Chicken 65", avoid), ["Deep fried"]);
// Things that must not be flagged.
assert.deepEqual(avoidMatches("Brown Rice Bowl", avoid), [], "brown rice is not white rice");
assert.deepEqual(avoidMatches("Veg Stir Fry", avoid), [], "a stir-fry is not deep fried");
assert.deepEqual(avoidMatches("Moong Dal Tadka", avoid), []);
assert.deepEqual(avoidMatches("Grilled Chicken Salad", avoid), []);
// A custom entry matches as text, case-insensitively.
assert.deepEqual(avoidMatches("Aloo Paratha", ["aloo"]), ["aloo"]);
assert.deepEqual(avoidMatches("Anything", []), []);

assert.equal(wantsVegOnly(["Vegetarian"]), true);
assert.equal(wantsVegOnly(["Jain", "Low carb"]), true);
assert.equal(wantsVegOnly(["Eggetarian"]), false, "Swiggy's veg flag can't separate egg from meat");
assert.equal(wantsVegOnly(["High protein"]), false);
assert.equal(dietConflict(false, ["Vegan"]), true);
assert.equal(dietConflict(undefined, ["Vegan"]), false, "unknown veg status is not a conflict");
assert.equal(dietConflict(false, []), false);

// A great score on the avoid list still ranks below a clean dish; unscored last.
{
  const dishes = [
    { name: "unscored", glycemic: null },
    { name: "fried, great score", glycemic: { match_score: 95 }, avoid_matches: ["Deep fried"] },
    { name: "clean, ok score", glycemic: { match_score: 60 }, avoid_matches: [] }
  ];
  const order = [...dishes].sort((a, b) => preferenceRank(b) - preferenceRank(a)).map((d) => d.name);
  assert.deepEqual(order, ["clean, ok score", "fried, great score", "unscored"]);
}

// A full menu can show dishes the diet rules out. They go below everything the
// person can eat: a vegan's "Best for you" began with Paneer Tikka.
{
  const dishes = [
    { name: "ruled out, great score", glycemic: { match_score: 97 }, diet_conflict: true },
    { name: "avoided", glycemic: { match_score: 5 }, avoid_matches: ["Maida"] },
    { name: "clean, poor score", glycemic: { match_score: 0 }, diet_conflict: false },
    { name: "unscored", glycemic: null, diet_conflict: false }
  ];
  const order = [...dishes].sort((a, b) => preferenceRank(b) - preferenceRank(a)).map((d) => d.name);
  assert.deepEqual(order, ["clean, poor score", "avoided", "ruled out, great score", "unscored"]);
}

// The agent is told what the code does, no more. The prompt once said a dish
// may carry a flag "such as ghee for a vegan". Nothing sets one.
{
  const told = (diet: string) => dietInstructions([diet]).join(" ");
  assert.deepEqual(dietInstructions([]), []);
  assert.deepEqual(dietInstructions(["Low carb", "Eggetarian"]), [], "nothing is removed for these, so nothing is claimed");

  assert.deepEqual(dietFlags("Dal Tadka in Ghee with Onion", ["Vegan"]), [], "sanity: a vegan's dish never carries a flag");
  assert.equal(dietConflict(true, ["Vegan"], "Dal Tadka in Ghee"), true, "sanity: named ghee is removed, not flagged");
  assert.match(told("Vegan"), /name says dairy or egg/);
  assert.match(told("Vegan"), /has not been checked for ghee/);
  assert.doesNotMatch(told("Vegan"), /diet_flags/);

  assert.ok(dietFlags("Onion Uttapam", ["Jain"]).length, "sanity: a Jain profile does get flags");
  assert.match(told("Jain"), /diet_flags: onion, garlic or potato/);
  for (const diet of ["Vegetarian", "Jain"]) {
    assert.equal(dietConflict(true, [diet], "Paneer Tikka"), false);
    assert.doesNotMatch(told(diet), /dairy/, `${diet}: dairy is not removed, and is not said to be`);
  }
  for (const diet of ["Vegetarian", "Vegan", "Jain"]) assert.match(told(diet), /get_restaurant_menu keeps them/);
}

// What the check can't see is said for the diets that are judged by the name.
assert.match(dietCaveat(["Vegan"])!, /may still use ghee/);
assert.match(dietCaveat(["Jain"])!, /Onion, garlic and potato/);
assert.equal(dietCaveat(["Vegetarian"]), null);
assert.equal(dietCaveat([]), null);

console.log("preferences: all checks passed");
