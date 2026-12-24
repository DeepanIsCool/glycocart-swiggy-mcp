/**
 * Contrast gate for the design tokens, in BOTH themes.
 *
 * Some of the people GlycoCart is for manage type 2 diabetes, which brings a higher
 * rate of retinopathy and reduced contrast sensitivity.
 * Low-contrast text is an accessibility failure aimed squarely at the people
 * the product exists for, so the palette is asserted, not eyeballed.
 *
 * The values are PARSED OUT OF globals.css rather than copied here. The old
 * version carried a "must mirror tailwind.config.ts" comment, which is a
 * promise, not a check — a hand-copied palette drifts silently.
 *
 * Run: npm run test:contrast
 */
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const rgb = (triple: string): [number, number, number] => {
  const [r, g, b] = triple.trim().split(/\s+/).map(Number);
  return [r, g, b];
};
const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
const luminance = (t: [number, number, number]) => {
  const [r, g, b] = t.map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: [number, number, number], b: [number, number, number]) => {
  const [l1, l2] = [luminance(a), luminance(b)];
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** Every `--token: r g b;` declaration inside one `:root { ... }` block. */
function tokensFrom(block: string): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  for (const m of block.matchAll(/--([a-z-]+):\s*(\d+\s+\d+\s+\d+)\s*;/g)) {
    out[m[1]] = rgb(m[2]);
  }
  return out;
}

const roots = [...css.matchAll(/:root\s*\{([\s\S]*?)\n\s*\}/g)]
  .map((m) => m[1])
  .filter((block) => block.includes("--ground:"));
assert.equal(roots.length, 2, `expected a light and a dark palette, found ${roots.length}`);

const light = tokensFrom(roots[0]);
const dark = { ...light, ...tokensFrom(roots[1]) }; // dark overrides only what it redefines

const SURFACES = ["ground", "plate", "well"];
const TEXT = ["ink", "ink-soft", "ink-muted", "leaf", "turmeric", "rust", "swiggy-text"];
const AA_NORMAL = 4.5;
/** Outlines and drawn lines, which carry meaning without being text (WCAG 1.4.11). */
const AA_SHAPE = 3;

for (const [themeName, theme] of [["light", light], ["dark", dark]] as const) {
  const failures: string[] = [];
  const need = (fg: string, bg: string, floor: number) => {
    assert.ok(theme[fg], `${themeName}: missing token --${fg}`);
    assert.ok(theme[bg], `${themeName}: missing token --${bg}`);
    const ratio = contrast(theme[fg], theme[bg]);
    if (ratio < floor) failures.push(`${fg} on ${bg}: ${ratio.toFixed(2)}, needs ${floor}`);
  };

  for (const t of TEXT) for (const s of SURFACES) need(t, s, AA_NORMAL);
  // The edge of a text box or an unselected choice, on every surface it sits on.
  for (const s of SURFACES) need("edge", s, AA_SHAPE);
  // The strokes that join a dish to its new place are drawn on the plate only.
  for (const line of ["line-up", "line-down", "line-same"]) need(line, "plate", AA_SHAPE);

  // Tinted grounds: the sample banner, selects and add buttons, problem notes.
  need("ink", "turmeric-pale", AA_NORMAL);
  need("turmeric", "turmeric-pale", AA_NORMAL);
  need("leaf", "leaf-pale", AA_NORMAL);
  need("ink", "leaf-pale", AA_NORMAL);
  need("rust", "rust-pale", AA_NORMAL);
  need("ink-soft", "rust-pale", AA_NORMAL);

  // Filled controls: the label must clear AA against its own fill. `on-accent`
  // is deliberately theme-independent: following `ink` would put a near-white
  // label on Swiggy orange at 2.16:1. A selected choice is `on-fill` on leaf,
  // and the button that empties a cart is `on-fill` on rust.
  need("on-accent", "swiggy", AA_NORMAL);
  need("on-fill", "leaf", AA_NORMAL);
  need("on-fill", "rust", AA_NORMAL);
  // The primary button is `bg-ink text-ground`, which flips with the theme.
  need("ground", "ink", AA_NORMAL);

  assert.deepEqual(failures, [], `${themeName} theme fails WCAG AA:\n  ${failures.join("\n  ")}`);
}

// Guard the specific regression this suite was written for: white on Swiggy
// orange is 2.16:1. If someone "restores" it, this fails loudly.
assert.ok(
  contrast([255, 255, 255], light["swiggy"]) < AA_NORMAL,
  "sanity: white on Swiggy orange should be known-bad"
);

console.log("contrast: light and dark tokens both pass WCAG AA on every surface");
