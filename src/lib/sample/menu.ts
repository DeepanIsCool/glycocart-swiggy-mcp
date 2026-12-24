/**
 * The made-up menu behind the landing page and /sample.
 *
 * Dish names are ordinary Indian dishes, because the ranking reads names. The
 * kitchens and prices are invented, and every kitchen's name starts with
 * "Sample" so a screenshot cannot pass for a real restaurant. No photos and no
 * ratings: there is nothing true to show.
 */

export const SAMPLE_KITCHENS = {
  tandoor: { id: "sample-tandoor", name: "Sample Tandoor" },
  udupi: { id: "sample-udupi", name: "Sample Udupi" },
  biryani: { id: "sample-biryani-house", name: "Sample Biryani House" }
} as const;

export interface SampleDish {
  id: string;
  name: string;
  price: number;
  veg: boolean;
  kitchen: keyof typeof SAMPLE_KITCHENS;
}

const dish = (id: string, name: string, price: number, kitchen: SampleDish["kitchen"], veg = true): SampleDish => ({
  id: `sample-${id}`,
  name,
  price,
  veg,
  kitchen
});

export const SAMPLE_DISHES: SampleDish[] = [
  dish("chole-bhature", "Chole Bhature", 179, "tandoor"),
  dish("chicken-biryani", "Hyderabadi Chicken Biryani", 289, "biryani", false),
  dish("masala-dosa", "Masala Dosa", 129, "udupi"),
  dish("butter-naan", "Butter Naan", 55, "tandoor"),
  dish("rajma-curry", "Rajma Curry", 199, "tandoor"),
  dish("paneer-tikka", "Paneer Tikka", 259, "tandoor"),
  dish("dal-tadka", "Dal Tadka", 189, "tandoor"),
  dish("undhiyu", "Undhiyu", 189, "tandoor"),
  dish("cucumber-raita", "Cucumber Raita", 69, "tandoor"),
  dish("jeera-rice", "Jeera Rice", 139, "tandoor"),
  dish("chicken-tikka", "Chicken Tikka", 279, "tandoor", false),
  dish("paneer-butter-masala", "Paneer Butter Masala", 249, "tandoor"),
  dish("palak-paneer", "Palak Paneer", 229, "tandoor"),
  dish("gulab-jamun", "Gulab Jamun", 79, "tandoor"),
  dish("idli-sambar", "Idli Sambar", 99, "udupi"),
  dish("millet-khichdi", "Foxtail Millet Khichdi", 219, "udupi"),
  dish("buttermilk", "Spiced Buttermilk", 49, "udupi"),
  dish("veg-biryani", "Veg Biryani", 199, "biryani"),
  dish("kathal-biryani", "Kathal Biryani", 219, "biryani")
];

/** What a search for "lunch" returns, in this order: the first eight above. */
export const LUNCH = SAMPLE_DISHES.slice(0, 8);

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    // "dosas" finds a dosa.
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));

/** Every word of the query has to be in the dish's name or its kitchen's. */
export function searchSampleMenu(query: string): SampleDish[] {
  const asked = words(query);
  if (!asked.length) return [];
  if (asked.length === 1 && asked[0] === "lunch") return LUNCH;
  return SAMPLE_DISHES.filter((d) => {
    const text = `${d.name} ${SAMPLE_KITCHENS[d.kitchen].name}`.toLowerCase();
    return asked.every((w) => text.includes(w));
  });
}
