import { avoidMatches, compareDishes, dietConflictReason, dietFlags } from "./preferences";
import { predictGlucoseResponse } from "./glycemic";
import { estimateNutrition, dishFromEstimate } from "./nutrition-estimate";
import type { UserProfile } from "./profile";
import { swiggyImageUrl } from "./swiggy-image";

/**
 * Scoring one dish and ordering a list of them for one person.
 *
 * This used to live inside the search_menu tool. It is on its own so that the
 * landing page and the sample at /sample can run the same code in the browser:
 * nothing here imports the AI SDK, the MCP client or a schema library.
 */

export interface RawMenuItem {
  id?: string | number;
  name: string;
  description?: string;
  price?: number;
  isVeg?: boolean;
  imageUrl?: string;
  restaurantId?: string | number;
  restaurantName?: string;
  rating?: string | number;
  totalRatings?: string;
  inStock?: number | boolean;
  hasVariants?: boolean;
  hasAddons?: boolean;
  isBestseller?: boolean;
}

export function idString(v: unknown): string | undefined {
  return v === null || v === undefined || v === "" ? undefined : String(v);
}

/**
 * Adds an estimate to a real menu item, and carries through the fields Swiggy
 * already returns. These used to be dropped on the floor, which is why the UI
 * had no images, no restaurant attribution and no stock state.
 */
export function scoreDish(item: RawMenuItem, profile: UserProfile) {
  const ruledOut = dietConflictReason(item.isVeg, profile.dietary, item.name);
  const base = {
    // Ids go to /api/cart as strings. Swiggy sends some as numbers, and a
    // number failed the cart route's validation as "Invalid cart request".
    id: idString(item.id),
    name: item.name,
    price: item.price,
    is_veg: item.isVeg,
    image_url: swiggyImageUrl(item.imageUrl),
    restaurant_id: idString(item.restaurantId),
    restaurant_name: item.restaurantName,
    rating: item.rating,
    total_ratings: item.totalRatings,
    is_bestseller: Boolean(item.isBestseller),
    // Swiggy sends 0/1 as often as a boolean; absent means "assume available".
    in_stock: item.inStock === undefined ? true : Boolean(item.inStock),
    // Variant/addon items have a "from" price that changes at cart time.
    has_options: Boolean(item.hasVariants || item.hasAddons),
    // The person's own onboarding answers, applied to this dish by name.
    avoid_matches: avoidMatches(item.name, profile.blocklist),
    diet_flags: dietFlags(item.name, profile.dietary),
    diet_conflict: ruledOut !== null,
    ...(ruledOut ? { diet_reason: ruledOut } : {})
  };

  const est = estimateNutrition(item.name, item.description);
  if (!est) {
    return {
      ...base,
      glycemic: null,
      note: "no nutrition estimate available — not scored"
    };
  }
  const pred = predictGlucoseResponse(dishFromEstimate({ ...item, id: base.id }, est), profile);
  return {
    ...base,
    glycemic: {
      predicted_peak_mg_dl: pred.peakMgDl,
      match_score: pred.matchScore,
      verdict: pred.verdict,
      calories: est.calories,
      carbs_g: est.carbs,
      protein_g: est.protein,
      fiber_g: est.fiber,
      estimate_confidence: est.confidence,
      estimate_basis: est.basis,
      // Sent so the UI can draw the curve without the browser ever holding
      // the user's metabolic profile.
      curve: pred.curve
    }
  };
}

export type ScoredDish = ReturnType<typeof scoreDish>;
export type RankedDish = ScoredDish & {
  /** Its place in the search as it came back, counted from 1. */
  listed_at: number;
};

/**
 * Best fit first; dishes on the person's avoid list after every clean one;
 * dishes that cannot be scored last. Dishes the stated diet rules out are
 * returned separately, so a caller can say how many and why.
 */
export function rankDishes(items: RawMenuItem[], profile: UserProfile) {
  const scored: RankedDish[] = items
    .map((it, i) => ({ ...scoreDish(it, profile), listed_at: i + 1 }))
    .sort(compareDishes);
  const shown = scored.filter((i) => !i.diet_conflict);
  // Judged on what is shown: a good chicken dish left out for a vegetarian used
  // to hide the fact that every dish they could eat was a poor fit.
  const rated = shown.filter((i) => i.glycemic);
  return {
    shown,
    leftOut: scored.filter((i) => i.diet_conflict),
    allPoor: rated.length > 0 && rated.every((i) => i.glycemic!.verdict === "poor")
  };
}
