"use client";

import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { carbCapReason, softCarbCap } from "@/lib/daily-log";
import { CONDITIONS, type ConditionId } from "@/lib/profile";
import { SAMPLE_AVOIDS, SAMPLE_DIETS, sampleProfile, type SampleDetails } from "@/lib/sample/person";

/**
 * The made-up person's details on /sample. Changing one changes the ranking the
 * next time something is asked, exactly as it does for a signed-in person.
 */
export function DetailsPanel({ details, onChange }: { details: SampleDetails; onChange: (d: SampleDetails) => void }) {
  const id = useId();
  const profile = sampleProfile(details);

  return (
    <div>
      <h2 className="text-lg font-semibold">This person&apos;s details</h2>
      <p className="mt-0.5 text-sm text-ink-muted">Made up. Change them and ask again.</p>

      <label htmlFor={`${id}-condition`} className="section-label mt-4 block">
        Condition
      </label>
      <select
        id={`${id}-condition`}
        value={details.condition}
        onChange={(e) => onChange({ ...details, condition: e.target.value as ConditionId })}
        className="field picker mt-1.5 font-semibold"
      >
        {CONDITIONS.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>

      <fieldset className="mt-4">
        <legend className="section-label">Eats</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {SAMPLE_DIETS.map((d) => (
            <label key={d.label} className="relative">
              <input
                type="radio"
                name={`${id}-diet`}
                className="peer absolute inset-0 cursor-pointer opacity-0"
                checked={details.diet === d.value}
                onChange={() => onChange({ ...details, diet: d.value })}
              />
              <span className="chip">{d.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className="section-label">Avoids</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {SAMPLE_AVOIDS.map((a) => {
            const on = details.avoids.includes(a);
            return (
              <label key={a} className="relative">
                <input
                  type="checkbox"
                  className="peer absolute inset-0 cursor-pointer opacity-0"
                  checked={on}
                  onChange={() =>
                    onChange({ ...details, avoids: on ? details.avoids.filter((x) => x !== a) : [...details.avoids, a] })
                  }
                />
                <span className="chip">{a}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <h3 className="section-label mt-6">Worked out from these</h3>
      <dl className="mt-1.5 text-sm">
        <Figure label="Carbs in a day, about" value={`${softCarbCap(profile)} g`} />
        <Figure label="Energy in a day, about" value={`${profile.dailyCalTarget.toLocaleString("en-IN")} kcal`} />
      </dl>
      <details className="group border-t border-edge/40 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold">
          How each was worked out
          <ChevronDown size={18} aria-hidden="true" className="shrink-0 transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <div className="space-y-2.5 pb-2 text-ink-soft">
          <p>Carbs: {carbCapReason(profile)}</p>
          <p>Energy: the app&apos;s default for keeping a steady weight, because no age, height or weight is given here.</p>
          <p>
            How strictly a dish is judged: a carb sensitivity of {profile.metabolic.insulinSensitivity}, a starting value
            for the condition. A higher one counts carbs for more against a dish.
          </p>
          <p>All of these are estimates, not measurements, and none of it is medical advice.</p>
        </div>
      </details>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-edge/40 py-2">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
