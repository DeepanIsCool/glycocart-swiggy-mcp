/**
 * Which dish comes first, and what is said about it.
 *
 * Four faults were found by running the ranking over a made-up menu:
 * - a vegan got Paneer Tikka first, because Swiggy's veg flag covers dairy;
 * - "Steamed Rice" was reported as a table match for Brown Rice and "Rumali
 *   Roti" for Ragi Roti, which halved the carbohydrate of plain rice's better
 *   known cousin and gave a refined roti a millet's fibre;
 * - "Masala Chai" was scored as a vegetable curry;
 * - for type 2 diabetes, dishes that all score 0 kept the search's order.
 *
 * Run: npm run test:rank-dishes
 */
import assert from "node:assert";
import { rankDishes, scoreDish, type RawMenuItem } from "./rank-dishes";
import { estimateNutrition } from "./nutrition-estimate";
import { dietConflictReason, dietFlags } from "./preferences";
import { buildUserProfile, type CalibrationAnswers, type ConditionId } from "./profile";

const person = (condition: ConditionId, dietary: string[] = [], blocklist: string[] = []) =>
  buildUserProfile("t", {
    displayName: "T",
    condition,
    crashes: "sometimes",
    activity: "light",
    goal: "maintain",
    dietary,
    blocklist,
    triggers: [],
    safeFoods: []
  } as CalibrationAnswers);

const menu = (...names: string[]): RawMenuItem[] =>
  names.map((name, i) => ({ id: i + 1, name, isVeg: !/chicken|egg|fish/i.test(name), price: 100, inStock: 1 }));
const order = (names: string[], p: ReturnType<typeof person>) => rankDishes(menu(...names), p).shown.map((d) => d.name);

// --- Moving the code out of the tool changed nothing for ordinary dishes ----
// Values recorded from the tool before the move, for prediabetes.
for (const [name, score, verdict, peak] of [
  ["Paneer Tikka", 97, "excellent", 107],
  ["Dal Tadka", 89, "excellent", 114],
  ["Rajma Curry", 87, "excellent", 116],
  ["Idli Sambar", 69, "good", 131],
  ["Masala Dosa", 41, "moderate", 146],
  ["Butter Naan", 36, "moderate", 148],
  ["Veg Biryani", 6, "poor", 159],
  ["Chole Bhature", 0, "poor", 172]
] as const) {
  const g = scoreDish({ name }, person("prediabetes")).glycemic;
  assert.deepEqual([g?.match_score, g?.verdict, g?.predicted_peak_mg_dl], [score, verdict, peak], name);
}
{
  const d = scoreDish({ id: 7, name: "Undhiyu", restaurantId: 9, inStock: 0 }, person("general"));
  assert.equal(d.glycemic, null, "an unknown dish is not scored");
  assert.deepEqual([d.id, d.restaurant_id, d.in_stock], ["7", "9", false]);
}
{
  const r = rankDishes(menu("Chole Bhature", "Undhiyu", "Dal Tadka"), person("general"));
  assert.deepEqual(r.shown.map((d) => [d.name, d.listed_at]), [["Dal Tadka", 3], ["Chole Bhature", 1], ["Undhiyu", 2]]);
}

// --- 1. A table match needs more than half the words, and the same grain ----
const basis = (n: string) => estimateNutrition(n)?.basis ?? null;
for (const [name, not] of [
  ["Steamed Rice", "Brown Rice"],
  ["Rumali Roti", "Ragi Roti"],
  ["Tandoori Roti", "Ragi Roti"],
  ["Veg Pulao", "Quinoa Pulao"],
  ["Vegetable Khichdi", "Oats"],
  ["Paneer Bhurji", "Egg Bhurji"]
]) {
  assert.ok(!basis(name)?.includes(not), `${name} must not be reported as ${not}, got "${basis(name)}"`);
}
for (const [name, row] of [
  ["Rajma", "Rajma"],
  ["Rajma Curry", "Rajma"],
  ["Millet Khichdi", "Foxtail Millet Khichdi"],
  ["Ragi Roti", "Ragi Roti"],
  ["Brown Rice", "Brown Rice"],
  ["Chicken Biryani", "Hyderabadi Chicken Biryani"],
  ["Greek Salad", "Greek Salad"],
  ["Moong Dal Tadka", "Dal Tadka"],
  ["Egg Bhurji", "Egg Bhurji"]
]) {
  assert.ok(basis(name)?.startsWith(`composition table match: ${row}`), `${name} should match ${row}, got "${basis(name)}"`);
}

// --- 2. Plain rice has a category; tea and coffee are not curry -------------
for (const name of ["Steamed Rice", "Plain Rice", "Lemon Rice", "Curd Rice"]) {
  assert.equal(basis(name), "category estimate: plain rice", name);
  assert.equal(estimateNutrition(name)?.carbs, 68, "plain rice reuses the jeera rice row");
}
assert.equal(basis("Veg Fried Rice"), "category estimate: rice-based main");
for (const name of ["Masala Chai", "Masala Tea", "Masala Coffee"]) {
  assert.equal(estimateNutrition(name, "Brewed with milk and cream"), null, `${name} is not a curry`);
}
assert.equal(basis("Green Tea"), "category estimate: unsweetened drink");
assert.equal(basis("Coffee Walnut Cake"), "category estimate: dessert");

// --- 3. Equal scores: the smaller estimated rise first ----------------------
{
  const names = ["Chole Bhature", "Jeera Rice", "Butter Naan", "Masala Dosa"];
  const scores = names.map((name) => scoreDish({ name }, person("t2d")).glycemic!.match_score);
  assert.deepEqual(scores, [0, 0, 0, 0], "sanity: all four tie for type 2 diabetes");
  assert.deepEqual(order(names, person("t2d")), ["Masala Dosa", "Butter Naan", "Jeera Rice", "Chole Bhature"]);
}

// --- 4. Vegan and Jain, read from the dish name -----------------------------
{
  const names = ["Paneer Tikka", "Butter Naan", "Cucumber Raita", "Gulab Jamun", "Dal Tadka", "Rajma Curry"];
  assert.deepEqual(order(names, person("general", ["Vegan"])), ["Dal Tadka", "Rajma Curry"]);
  assert.equal(order(names, person("general", ["Vegetarian"])).length, 6, "dairy is fine for a vegetarian");
  assert.equal(dietConflictReason(true, ["Vegan"], "Eggless Mango Lassi"), "dairy or egg in the name");
  assert.equal(dietConflictReason(true, ["Vegan"], "Peanut Butter Toast"), null, "peanut butter is not dairy");
  assert.equal(dietConflictReason(true, ["Vegan"], "Butternut Squash Soup"), null);
  assert.equal(dietConflictReason(true, ["Vegan"], "Coconut Milk Stew"), null);
  assert.equal(dietConflictReason(true, ["Vegan"], "Soy Milk Shake"), null);
  assert.equal(dietConflictReason(true, ["Vegan"], "Eggplant Curry"), null);
  assert.equal(dietConflictReason(false, ["Vegan"], "Chicken Tikka"), "not vegetarian");
}
{
  const jain = person("general", ["Jain"]);
  assert.deepEqual(dietFlags("Onion Uttapam", ["Jain"]), ["onion"]);
  assert.deepEqual(dietFlags("Garlic Naan with Aloo", ["Jain"]), ["garlic", "potato"]);
  assert.deepEqual(dietFlags("Onion Uttapam", ["Vegetarian"]), []);
  const names = ["Aloo Paneer Tikka", "Paneer Tikka", "Dal Tadka"];
  const r = rankDishes(menu(...names), jain);
  assert.equal(r.leftOut.length, 0, "a Jain flag is shown, not hidden");
  assert.equal(r.shown[2].name, "Aloo Paneer Tikka", "and it ranks below dishes without one");
}

// --- Poor fits are judged on the dishes actually shown ----------------------
{
  const r = rankDishes(menu("Veg Biryani", "Chicken Tikka"), person("prediabetes", ["Vegetarian"]));
  assert.equal(r.allPoor, true, "the only dish left is a poor fit, whatever was left out");
}

console.log("rank-dishes: all checks passed");
