import { dietConflictReason } from "../preferences";
import { rankDishes, type RankedDish } from "../rank-dishes";
import { LUNCH, SAMPLE_KITCHENS } from "./menu";
import { sampleProfile, type SampleDetails } from "./person";

/** The sample's lunch search twice over: as it is listed, and as it is ranked for one person. */
export function lunchOrders(details: SampleDetails): {
  listed: RankedDish[];
  ranked: RankedDish[];
  leftOut: (RankedDish & { reason: string })[];
} {
  const profile = sampleProfile(details);
  const { shown, leftOut } = rankDishes(
    LUNCH.map((d) => ({
      id: d.id,
      name: d.name,
      price: d.price,
      isVeg: d.veg,
      restaurantId: SAMPLE_KITCHENS[d.kitchen].id,
      restaurantName: SAMPLE_KITCHENS[d.kitchen].name
    })),
    profile
  );
  return {
    listed: [...shown, ...leftOut].sort((a, b) => a.listed_at - b.listed_at),
    ranked: shown,
    leftOut: leftOut.map((d) => ({ ...d, reason: dietConflictReason(d.is_veg, profile.dietary, d.name) ?? "" }))
  };
}
