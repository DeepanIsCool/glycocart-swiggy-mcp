/**
 * Self-check for the onboarding → metabolic-model derivation.
 * These numbers drive every glucose curve the app shows, so the mapping is
 * pinned here: a silent change to a prior would silently change what a
 * diabetic user is told to eat.
 *
 * Run: npm run test:profile
 */
import assert from "node:assert";
import {
  eagFromHba1c,
  deriveMetabolicProfile,
  deriveCalorieTarget,
  buildUserProfile,
  calorieTargetDetail,
  conditionLabelFor,
  workingFor,
  type CalibrationAnswers
} from "./profile";

const base: CalibrationAnswers = {
  displayName: "Test",
  condition: "general",
  crashes: "never",
  activity: "light",
  goal: "maintain",
  dietary: [],
  blocklist: [],
  triggers: [],
  safeFoods: []
};

// --- ADA estimated-average-glucose formula --------------------------------
// Published reference points: 6% -> ~126 mg/dL, 7% -> ~154 mg/dL.
assert.ok(Math.abs(eagFromHba1c(6) - 126) < 1, `eAG(6%) should be ~126, got ${eagFromHba1c(6)}`);
assert.ok(Math.abs(eagFromHba1c(7) - 154) < 1, `eAG(7%) should be ~154, got ${eagFromHba1c(7)}`);

// --- Fasting baseline precedence: stated value beats HbA1c beats prior -----
const stated = deriveMetabolicProfile({ ...base, fastingGlucose: 101, hba1c: 9 });
assert.equal(stated.fastingBaseline, 101, "a stated fasting glucose must win over HbA1c");

const fromA1c = deriveMetabolicProfile({ ...base, hba1c: 6 });
assert.ok(Math.abs(fromA1c.fastingBaseline - 126) <= 1, "HbA1c should drive the baseline when no fasting value given");

const fromPrior = deriveMetabolicProfile(base);
assert.equal(fromPrior.fastingBaseline, 88, "no labs -> condition prior");

// --- Sensitivity responds to the calibration answers in the right direction
const sedentaryCrashy = deriveMetabolicProfile({ ...base, crashes: "often", activity: "sedentary" });
assert.ok(
  sedentaryCrashy.insulinSensitivity > fromPrior.insulinSensitivity,
  "frequent crashes + sedentary must raise carb sensitivity"
);
const athlete = deriveMetabolicProfile({ ...base, crashes: "never", activity: "very" });
assert.ok(
  athlete.insulinSensitivity < fromPrior.insulinSensitivity,
  "high activity must lower carb sensitivity"
);

// --- Clamping holds at both ends ------------------------------------------
const extreme = deriveMetabolicProfile({ ...base, condition: "t2d", crashes: "often", activity: "sedentary", hba1c: 11 });
assert.ok(extreme.insulinSensitivity <= 1.1, "sensitivity must clamp at the top");
assert.ok(extreme.fastingBaseline <= 200, "baseline must clamp at the top");
const floor = deriveMetabolicProfile({ ...base, condition: "general", activity: "very" });
assert.ok(floor.insulinSensitivity >= 0.35, "sensitivity must clamp at the bottom");

// --- Reproduces the previously hand-tuned reference profiles ---------------
// Guards against a prior change silently shifting everyone's curves.
const pcos = deriveMetabolicProfile({ ...base, condition: "pcos_ir" });
assert.ok(
  Math.abs(pcos.baselineAUC - 8400) < 500,
  `PCOS+IR baselineAUC should stay near the tuned 8400, got ${pcos.baselineAUC}`
);
const pre = deriveMetabolicProfile({ ...base, condition: "prediabetes" });
assert.ok(
  Math.abs(pre.baselineAUC - 11200) < 800,
  `prediabetic baselineAUC should stay near the tuned 11200, got ${pre.baselineAUC}`
);

// --- Every derived number is explained to the user ------------------------
assert.ok(pcos.derivation.length >= 3, "derivation must explain baseline, sensitivity and load");
assert.ok(
  pcos.derivation.some((d) => d.toLowerCase().includes("estimate")),
  "derivation must state plainly that these are estimates"
);

// --- Calorie target -------------------------------------------------------
const withBody = deriveCalorieTarget({ ...base, age: 29, sex: "female", heightCm: 165, weightKg: 62, activity: "light" });
assert.ok(withBody > 1500 && withBody < 2400, `Mifflin-St Jeor target out of sane range: ${withBody}`);
const noBody = deriveCalorieTarget({ ...base, goal: "lose" });
assert.equal(noBody, 1700, "missing body metrics should fall back to a sane editable default");
const losing = deriveCalorieTarget({ ...base, age: 29, sex: "female", heightCm: 165, weightKg: 62, goal: "lose" });
assert.ok(losing < withBody, "a weight-loss goal must lower the target");

// --- Whole-profile assembly ------------------------------------------------
const profile = buildUserProfile("uid-1", { ...base, displayName: "  Priya  ", condition: "pcos_ir", triggers: ["", "white rice"] });
assert.equal(profile.displayName, "Priya", "display name is trimmed");
assert.equal(profile.id, "uid-1");
assert.deepEqual(profile.metabolic.triggers, ["white rice"], "empty trigger entries are dropped");
assert.equal(profile.conditionLabel, "PCOS with insulin resistance");

// The explanation must describe the number actually used. A fasting value of
// 260 was clamped to 200 while the derivation still said "260 ... the value
// you entered", side by side on the Profile screen.
{
  const m = deriveMetabolicProfile({ ...base, fastingGlucose: 260 });
  assert.equal(m.fastingBaseline, 200);
  const line = m.derivation.find((d) => d.startsWith("Fasting baseline"))!;
  assert.ok(line.startsWith("Fasting baseline 200 mg/dL"), `derivation must quote the clamped value: ${line}`);
  assert.ok(line.includes("260"), "and say what the entered value was");
}

// The calorie floor is reported, not hidden behind "rounded to the nearest 50".
{
  const d = calorieTargetDetail({ ...base, age: 80, heightCm: 140, weightKg: 35, sex: "female", goal: "lose" });
  assert.equal(d.target, 1200);
  assert.equal(d.limit, "floor");
  assert.equal(calorieTargetDetail({ ...base, age: 30, heightCm: 170, weightKg: 65, sex: "male" }).limit, null);
}

// The label is looked up from the id, so a profile saved with the old wording
// shows the new one without being saved again.
assert.equal(conditionLabelFor("general"), "No diagnosis");
assert.equal(conditionLabelFor("t2d"), "Type 2 diabetes");
assert.equal(conditionLabelFor("not-an-id" as any), "No diagnosis", "an id from another version still has a label");

// The working is shown to people and handed to the agent. It speaks of carbs
// and of how strictly a dish is judged, and offers nothing the app doesn't have.
for (const condition of ["general", "pcos", "pcos_ir", "prediabetes", "t2d"] as const) {
  for (const labs of [{}, { hba1c: 6 }, { fastingGlucose: 101 }]) {
    const lines = deriveMetabolicProfile({ ...base, condition, ...labs }).derivation;
    assert.doesNotMatch(lines.join(" "), /glucose|CGM|spike|\u2014/i);
    assert.match(lines[lines.length - 1], /estimates, not clinical measurements/, "the last line says what these are");
  }
}

// The working is written again from the answers, so an older profile reads in
// today's words. If the figures no longer agree, the saved lines are kept: the
// explanation must match the numbers beside it.
{
  const p = buildUserProfile("uid-2", { ...base, condition: "t2d" });
  const old = { ...p, metabolic: { ...p.metabolic, derivation: ["old wording"] } };
  assert.deepEqual(workingFor(old), p.metabolic.derivation);
  const other = { ...old, metabolic: { ...old.metabolic, fastingBaseline: 99 } };
  assert.deepEqual(workingFor(other), ["old wording"]);
}

console.log("profile: all checks passed");
