/**
 * The onboarding answers about diet and foods to avoid, applied to real dishes.
 *
 * Until this existed the avoid list fed nothing: "Deep fried" or "Maida" was
 * saved and shown on Profile, then ignored by every search. And a vegetarian's
 * non-veg dishes were only mentioned to the model while still being drawn as
 * cards with an add-to-cart button.
 *
 * Matching is by dish name, the only thing Swiggy gives us. It is a flag for
 * the person to see, not a claim about the recipe, so it errs towards obvious
 * names and never hides a dish for an avoid-list match, only for diet.
 */

/** Keyword patterns for the avoid chips onboarding offers. Custom entries match as plain text. */
const AVOID_PATTERNS: Record<string, RegExp> = {
  "refined sugar":
    /\b(dessert|sweet|halwa|gulab|jalebi|cake|pastry|brownie|ice ?cream|kheer|rasgulla|rasmalai|ladoo|laddu|barfi|mithai|donut|doughnut|waffle|pancake|kulfi|payasam)\b/i,
  "white rice": /\b(rice|biryani|biriyani|pulao|pulav|khichdi|curd rice|lemon rice|jeera rice)\b/i,
  maida: /\b(naan|kulcha|bhatura|bhature|pizza|pasta|momo|momos|burger|maida|white bread|croissant|puff|samosa|kachori|noodles?|chowmein|lasagna)\b/i,
  "deep fried":
    /\b(fried|fries|pakora|pakoda|bhaji|bhajji|samosa|vada|wada|puri|poori|bhatura|bhature|tempura|nuggets?|crispy|kachori|cutlet|65|chips)\b/i,
  "sugary drinks": /\b(cola|coke|pepsi|soda|soft drink|shake|milkshake|lemonade|iced tea|cold drink|mojito|frappe|smoothie)\b/i,
  "excess dairy": /\b(paneer|cheese|cheesy|cream|creamy|butter|malai|makhani|kheer|lassi|milkshake|ghee)\b/i
};

// "Brown rice" and "brown bread" shouldn't read as white rice or maida, and a
// stir-fry isn't deep fried.
const NOT_WHITE = /\bbrown (rice|bread)\b|\bmillet\b|\bquinoa\b/i;
const NOT_DEEP = /\bstir[- ]?fr(y|ied)\b|\bpan[- ]?fried\b|\bair[- ]?fried\b/i;

export function avoidMatches(dishName: string, blocklist: string[]): string[] {
  const name = dishName ?? "";
  const hits: string[] = [];
  for (const entry of blocklist ?? []) {
    const key = entry.trim().toLowerCase();
    if (!key) continue;
    const pattern = AVOID_PATTERNS[key];
    const hit = pattern
      ? pattern.test(name) &&
        !((key === "white rice" || key === "maida") && NOT_WHITE.test(name)) &&
        !(key === "deep fried" && NOT_DEEP.test(name))
      : name.toLowerCase().includes(key);
    if (hit) hits.push(entry.trim());
  }
  return hits;
}

/**
 * Whether the stated diet excludes non-veg dishes outright. Eggetarian is not
 * included: Swiggy's veg flag puts egg dishes on the non-veg side, so it can't
 * tell an omelette from chicken.
 */
export function wantsVegOnly(dietary: string[]): boolean {
  return (dietary ?? []).some((d) => /^(vegetarian|vegan|jain)$/i.test(d.trim()));
}

/**
 * Dairy and egg, as dish names write them. Swiggy's veg flag puts paneer, curd
 * and ghee on the vegetarian side, so a vegan's first result was Paneer Tikka.
 */
const DAIRY_OR_EGG =
  /\b(paneer|cheese|cheesy|butter|ghee|cream|creamy|malai|makhani|makhanwala|curd|dahi|yog(?:h)?urt|raita|lassi|buttermilk|chaas|milk|milkshakes?|kheer|khoya|mawa|rabdi|rabri|shrikhand|kulfi|rasmalai|rasgulla|gulab jamun|peda|barfi|burfi|sandesh|feta|mozzarella|egg|eggs|omelette|omelet|anda|mayo|mayonnaise)\b/i;
// Plant versions of the same words. Removed before the check, so "Peanut Butter
// and Cheese" still counts.
const PLANT = /\b(peanut|almond|cashew|soy|soya|oat|coconut|vegan)[- ](butter|milk(?:shakes?)?|cream|curd|yog(?:h)?urt|cheese|mayo|mayonnaise|paneer)\b/gi;

/** Names a Jain diet leaves out. Flagged for the person to see, never hidden. */
const JAIN_FLAGS: [string, RegExp][] = [
  ["onion", /\b(onions?|pyaz|pyaaz)\b/i],
  ["garlic", /\b(garlic|lasun|lehsun|lasooni|lahsuni)\b/i],
  ["potato", /\b(potato(?:es)?|aloo|alu|batata|fries)\b/i]
];

const follows = (dietary: string[], diet: RegExp) => (dietary ?? []).some((d) => diet.test(d.trim()));
export const isVegan = (dietary: string[]): boolean => follows(dietary, /^vegan$/i);
const isJain = (dietary: string[]): boolean => follows(dietary, /^jain$/i);

/**
 * Why the stated diet rules a dish out, in words that fit after "Left out,", or
 * null when it doesn't. Unknown veg status is not a conflict. The vegan check is
 * by name only: ghee in a dal is invisible here, and `dietCaveat` says so next
 * to every list ranked for a vegan.
 */
export function dietConflictReason(isVeg: boolean | undefined, dietary: string[], name = ""): string | null {
  if (isVeg === false && wantsVegOnly(dietary)) return "not vegetarian";
  if (isVegan(dietary) && DAIRY_OR_EGG.test(name.replace(PLANT, " "))) return "dairy or egg in the name";
  return null;
}

/** A dish the stated diet rules out. */
export function dietConflict(isVeg: boolean | undefined, dietary: string[], name = ""): boolean {
  return dietConflictReason(isVeg, dietary, name) !== null;
}

/** For a Jain profile, which of onion, garlic and potato the name mentions. */
export function dietFlags(name: string, dietary: string[]): string[] {
  if (!isJain(dietary)) return [];
  return JAIN_FLAGS.filter(([, re]) => re.test(name ?? "")).map(([word]) => word);
}

/** What the checks above cannot see, for the person. Null for a diet that Swiggy's own veg mark covers. */
export function dietCaveat(dietary: string[]): string | null {
  const said = [
    isVegan(dietary) && "Vegan is judged by a dish's name, so a kitchen may still use ghee.",
    isJain(dietary) && "Onion, garlic and potato are looked for in a dish's name, so a kitchen may still use them."
  ].filter(Boolean);
  return said.length ? said.join(" ") : null;
}

/**
 * What the agent is told about this person's diet, one instruction per entry.
 * Kept beside the checks it describes: the prompt used to promise a ghee flag
 * for a vegan that no code sets, so a missing one read as "checked for ghee".
 */
export function dietInstructions(dietary: string[]): string[] {
  if (!wantsVegOnly(dietary)) return [];
  const vegan = isVegan(dietary);
  const out = vegan ? "that Swiggy marks non-veg, or whose name says dairy or egg" : "that Swiggy marks non-veg";
  const rules = [
    `search_menu has already removed dishes ${out}; diet_excluded says how many. get_restaurant_menu keeps them, marked diet_conflict: true, and the person is not shown them. Never recommend one. Groceries are not checked against the diet at all: read is_veg and the name yourself.`
  ];
  if (vegan) {
    rules.push(
      "The dairy and egg check reads the dish NAME only and sets no flag. A dal or curry that is still listed has not been checked for ghee, curd or cream. When you recommend one, say the kitchen may use ghee and that it is worth asking. Never promise that a dish is vegan or dairy-free."
    );
  }
  if (isJain(dietary)) {
    rules.push(
      "Dishes may carry diet_flags: onion, garlic or potato in the NAME, which their diet leaves out. Prefer a dish without one, and if you mention a flagged dish, say why it is flagged. No flag only means the name does not say so, so tell them to check with the kitchen. Never promise that a dish is Jain."
    );
  }
  return rules;
}

interface Rankable {
  glycemic?: { match_score?: number; predicted_peak_mg_dl?: number } | null;
  avoid_matches?: string[];
  diet_flags?: string[];
  diet_conflict?: boolean;
}

/**
 * Sort key for dishes: scored by match score, those on the avoid list or
 * carrying a diet flag below every clean one, those the diet rules out below
 * these (a full menu can show them), unscored last. Unscored stays last because
 * a missing estimate is not evidence the dish is fine.
 */
export function preferenceRank(i: Rankable): number {
  if (!i?.glycemic) return -1000;
  const score = Number(i.glycemic.match_score) || 0;
  return (i.diet_conflict ? -400 : 0) + (i.avoid_matches?.length || i.diet_flags?.length ? -200 : 0) + score;
}

/**
 * Sort order for dishes, best first. The score bottoms out at 0, where a dosa
 * and a plate of chole bhature used to tie and keep the search's order; the
 * smaller estimated rise decides then.
 */
export function compareDishes(a: Rankable, b: Rankable): number {
  return (
    preferenceRank(b) - preferenceRank(a) ||
    (Number(a?.glycemic?.predicted_peak_mg_dl) || 0) - (Number(b?.glycemic?.predicted_peak_mg_dl) || 0)
  );
}
