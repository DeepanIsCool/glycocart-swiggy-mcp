import { buildUserProfile, type ConditionId, type UserProfile } from "../profile";

/**
 * The made-up person whose details the visitor can change. Shared by the
 * landing page and /sample, so what is chosen on one is still chosen on the
 * other. Everything the visitor doesn't choose is the questionnaire's default.
 */
export interface SampleDetails {
  condition: ConditionId;
  diet: "Vegetarian" | "Vegan" | null;
  avoids: string[];
}

export const DEFAULT_DETAILS: SampleDetails = {
  condition: "prediabetes",
  diet: "Vegetarian",
  avoids: ["Deep fried"]
};

export const SAMPLE_DIETS: { value: SampleDetails["diet"]; label: string }[] = [
  { value: "Vegetarian", label: "Vegetarian" },
  { value: "Vegan", label: "Vegan" },
  { value: null, label: "No restriction" }
];

/** The questionnaire's own list, less sugary drinks: this menu has none. */
export const SAMPLE_AVOIDS = ["Deep fried", "White rice", "Maida", "Refined sugar", "Excess dairy"];

const CONDITION_IDS: ConditionId[] = ["prediabetes", "t2d", "pcos", "pcos_ir", "general"];

export function sampleProfile(d: SampleDetails): UserProfile {
  return buildUserProfile("sample", {
    displayName: "Sample",
    defaultAddressId: "sample-address",
    defaultAddressLabel: "Sample address",
    condition: d.condition,
    crashes: "sometimes",
    activity: "light",
    goal: "maintain",
    dietary: d.diet ? [d.diet] : [],
    blocklist: d.avoids,
    triggers: [],
    safeFoods: []
  });
}

export const sameDetails = (a: SampleDetails, b: SampleDetails) =>
  a.condition === b.condition && a.diet === b.diet && [...a.avoids].sort().join() === [...b.avoids].sort().join();

/** Details read back from storage are checked field by field; anything odd falls back. */
export function readDetails(v: unknown): SampleDetails {
  const d = (v ?? {}) as Partial<SampleDetails>;
  return {
    condition: CONDITION_IDS.includes(d.condition as ConditionId) ? (d.condition as ConditionId) : DEFAULT_DETAILS.condition,
    diet: d.diet === "Vegan" || d.diet === "Vegetarian" || d.diet === null ? d.diet : DEFAULT_DETAILS.diet,
    avoids: Array.isArray(d.avoids) ? SAMPLE_AVOIDS.filter((a) => d.avoids!.includes(a)) : DEFAULT_DETAILS.avoids
  };
}
