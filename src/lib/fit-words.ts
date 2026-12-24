/**
 * How a scored dish is described on screen: a fit in words, then grams. The
 * model's own field names (verdict, predicted peak) stay as they are, because
 * saved chats carry them.
 */

export type Verdict = "excellent" | "good" | "moderate" | "poor";
export type FitTone = "leaf" | "turmeric" | "rust";

export const FIT: Record<Verdict, { label: string; tone: FitTone }> = {
  excellent: { label: "Very good fit", tone: "leaf" },
  good: { label: "Good fit", tone: "leaf" },
  moderate: { label: "Fair fit", tone: "turmeric" },
  poor: { label: "Poor fit", tone: "rust" }
};

/** "8 g carbs, 28 g protein". Protein when the dish has plenty, fibre otherwise. */
export function gramsLine(g: { carbs_g: number; protein_g: number; fiber_g: number }): string {
  const second = g.protein_g >= 20 ? `${g.protein_g} g protein` : `${g.fiber_g} g fibre`;
  return `${g.carbs_g} g carbs, ${second}`;
}

/** "deep fried" or "deep fried and maida": the person's own words, lower case. */
export function listWords(words: string[]): string {
  const w = words.map((x) => x.toLowerCase());
  return w.length < 2 ? (w[0] ?? "") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`;
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}
