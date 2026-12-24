import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDown, Settings as SettingsIcon } from "lucide-react";
import {
  calorieTargetDetail,
  conditionLabelFor,
  workingFor,
  type CalibrationAnswers,
  type UserProfile
} from "@/lib/profile";
import { listWords } from "@/lib/fit-words";

const CRASHES: Record<CalibrationAnswers["crashes"], string> = {
  never: "Rarely",
  sometimes: "Sometimes",
  often: "Often"
};
const ACTIVITY: Record<CalibrationAnswers["activity"], string> = {
  sedentary: "Mostly sitting",
  light: "Light",
  moderate: "Moderate",
  very: "Very active"
};
const GOAL: Record<CalibrationAnswers["goal"], string> = {
  lose: "Lose weight",
  maintain: "Maintain",
  gain: "Gain weight"
};

/**
 * The calorie target has no line in the saved working, so the explanation is
 * rebuilt here from the same rule `deriveCalorieTarget` uses: Mifflin-St Jeor
 * only when age, height and weight are all present, otherwise a fixed default
 * per goal.
 */
function calorieExplanation(p: UserProfile): string {
  const { age, heightCm, weightKg, sex } = p.answers;
  if (age && heightCm && weightKg) {
    const inputs =
      sex === "male" || sex === "female"
        ? "your age, height, weight, sex and activity level"
        : "your age, height, weight and activity level, halfway between the male and female formulas since sex wasn't given";
    const adjust =
      p.goal === "lose" ? ", then 15% lower for weight loss" : p.goal === "gain" ? ", then 10% higher to gain" : "";
    const { limit } = calorieTargetDetail(p.answers);
    const held =
      limit === "floor"
        ? " The formula came out below 1200 kcal, so it is held at 1200, the lowest this app will suggest."
        : limit === "ceiling"
          ? " The formula came out above 4000 kcal, so it is held at 4000."
          : " Rounded to the nearest 50.";
    return `Daily target ${p.dailyCalTarget} kcal from the Mifflin-St Jeor equation, using ${inputs}${adjust}.${held}`;
  }
  return `Daily target ${p.dailyCalTarget} kcal is the default for your goal, because age, height and weight weren't all given. Add them to calculate one for you.`;
}

/** Everything GlycoCart holds about a person, what it worked out from it, and how. */
export function ProfileView({ profile }: { profile: UserProfile }) {
  const m = profile.metabolic;
  const ans = profile.answers;
  const working = workingFor(profile);

  const answers: { label: string; value: ReactNode }[] = [
    { label: "HbA1c", value: typeof ans.hba1c === "number" ? `${ans.hba1c}%` : "Not given" },
    {
      label: "Fasting glucose",
      value: typeof ans.fastingGlucose === "number" ? `${ans.fastingGlucose} mg/dL` : "Not given"
    },
    { label: "Crash after carbs", value: CRASHES[ans.crashes] ?? ans.crashes },
    { label: "Activity", value: ACTIVITY[ans.activity] ?? ans.activity },
    { label: "Goal", value: GOAL[ans.goal] ?? ans.goal },
    {
      label: "Body",
      value:
        [
          ans.age ? `${ans.age} years` : null,
          ans.heightCm ? `${ans.heightCm} cm` : null,
          ans.weightKg ? `${ans.weightKg} kg` : null
        ]
          .filter(Boolean)
          .join(", ") || "Not given"
    },
    { label: "Eats", value: listWords(profile.dietary) || "No restriction" },
    { label: "Avoids", value: listWords(profile.blocklist) || "Nothing listed" },
    { label: "Sits well", value: listWords(m.safeFoods) || "Nothing listed" },
    { label: "Doesn't sit well", value: listWords(m.triggers) || "Nothing listed" },
    {
      label: "Delivering to",
      value: profile.defaultAddressLabel ?? (
        <Link href="/settings" className="font-semibold underline underline-offset-4">
          Pick an address in Settings
        </Link>
      )
    }
  ];

  return (
    <div>
      <header className="mb-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="display break-words text-4xl">{profile.displayName}</h1>
          <p className="mt-1 text-base text-ink-soft">{conditionLabelFor(profile.condition)}</p>
        </div>
        {/* Settings has no tab of its own; this is its way in. */}
        <Link href="/settings" className="app-bar-action -mr-2 shrink-0" aria-label="Settings">
          <SettingsIcon size={21} aria-hidden="true" />
        </Link>
      </header>

      <section aria-labelledby="numbers" className="plate px-4 pb-2 pt-4 sm:px-5">
        <h2 id="numbers" className="text-lg font-semibold">
          What dishes are ranked with
        </h2>
        <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
          <Stat label="fasting baseline" value={m.fastingBaseline} unit="mg/dL" />
          <Stat label="carb sensitivity" value={m.insulinSensitivity.toFixed(2)} />
          <Stat label="energy in a day" value={profile.dailyCalTarget.toLocaleString("en-IN")} unit="kcal" />
        </dl>
        <p className="mt-3 max-w-prose text-sm text-ink-soft">
          Estimates from your answers, not clinical measurements, and not medical advice.
        </p>
        <details className="group mt-3 border-t border-well text-sm">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between font-semibold">
            How each was worked out
            <ChevronDown size={18} aria-hidden="true" className="shrink-0 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <div className="max-w-prose space-y-2.5 pb-1 text-ink-soft">
            {[...working.slice(0, -1), calorieExplanation(profile), ...working.slice(-1)].map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </details>
      </section>

      <section aria-labelledby="answers" className="plate mt-4 px-4 pb-5 pt-4 sm:px-5">
        <h2 id="answers" className="text-lg font-semibold">
          Your answers
        </h2>
        <dl className="rows mt-1.5">
          {answers.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-5 py-2.5 text-sm">
              <dt className="shrink-0 text-ink-muted">{row.label}</dt>
              <dd className="min-w-0 break-words text-right font-medium first-letter:uppercase">{row.value}</dd>
            </div>
          ))}
        </dl>
        <Link href="/onboarding" className="btn-primary mt-4">
          Change answers
        </Link>
      </section>

      <p className="mt-5 text-sm text-ink-muted">
        Last changed{" "}
        {new Date(profile.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
      </p>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums leading-7">
        {value}
        {unit && <span className="ml-1 text-sm font-medium text-ink-muted">{unit}</span>}
      </dd>
    </div>
  );
}
