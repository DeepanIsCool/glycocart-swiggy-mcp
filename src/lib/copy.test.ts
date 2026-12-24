/**
 * What the screens say.
 *
 * GlycoCart speaks of health details and of how well a dish fits, in carbs,
 * fibre and protein. It does not lead with glucose. This reads every string and
 * every piece of text written in the screens (not comments, class names or
 * identifiers) and fails on the old words. The one lab test the app asks about
 * is called "fasting glucose" on a lab report, so it keeps that name where the
 * app asks for it or shows it back, and the working behind an estimate may give
 * its unit.
 *
 * Run: npm run test:copy
 */
import assert from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

/** Everything drawn on a screen, plus the library files whose strings reach one. */
const FILES = [
  ...walk(join(ROOT, "src/app")).filter((f) => f.endsWith(".tsx")),
  ...walk(join(ROOT, "src/components")).filter((f) => /\.tsx?$/.test(f)),
  ...walk(join(ROOT, "src/lib/sample")).filter((f) => f.endsWith(".ts")),
  ...["fit-words.ts", "tool-words.ts", "profile.ts", "daily-log.ts", "preferences.ts"].map((f) => join(ROOT, "src/lib", f))
];

const OLD = /glucose|glyc(?!ocart)a?emic|blood sugar|metabolic|\bspik(?:e|es|ed|ing)\b|\bpeaks?\b|mg\/dl|\bCGM\b|insulin sensitivity/i;
const DASH = /\u2014|\s\u2013\s/;
const EMOJI = /\p{Extended_Pictographic}/u;

/** [file, text that may stay]. The lab value, and the unit in the working behind an estimate. */
const ALLOWED: [string, RegExp][] = [
  ["src/components/onboarding-wizard.tsx", /fasting glucose|^fastingGlucose$|mg\/dL/i],
  ["src/components/profile-view.tsx", /^Fasting glucose$|mg\/dL/],
  ["src/components/rise-curve.tsx", /mg\/dL/],
  ["src/lib/profile.ts", /mg\/dL/]
];

interface Found {
  file: string;
  line: number;
  text: string;
}

/** Strings, templates and JSX text. Skips imports, class names, keys and other names a person never reads. */
function strings(file: string): Found[] {
  const src = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
  const out: Found[] = [];
  const add = (node: ts.Node, text: string) => {
    const t = text.replace(/\s+/g, " ").trim();
    if (t) out.push({ file: relative(ROOT, file), line: src.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: t });
  };
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node)) return;
    if (ts.isJsxAttribute(node) && /^(className|id|htmlFor|href|key|type|name)$/.test(node.name.getText())) return;
    if (ts.isElementAccessExpression(node)) return visit(node.expression);
    if (ts.isJsxText(node)) add(node, node.text);
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) add(node, node.text);
    else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) add(node, node.text);
    ts.forEachChild(node, visit);
  };
  visit(src);
  return out;
}

const all = FILES.flatMap(strings);
assert.ok(all.length > 800, `sanity: expected hundreds of strings, found ${all.length}`);
assert.ok(all.some((s) => /It cannot order or pay/.test(s.text)), "sanity: the landing page is being read");

const problems = all.filter(({ file, text }) => {
  if (DASH.test(text) || EMOJI.test(text)) return true;
  if (!OLD.test(text)) return false;
  return !ALLOWED.some(([f, ok]) => {
    if (f !== file) return false;
    return !OLD.test(text.replace(new RegExp(ok, ok.flags.includes("g") ? ok.flags : ok.flags + "g"), ""));
  });
});
assert.deepEqual(
  problems.map((p) => `${p.file}:${p.line}  ${p.text.slice(0, 140)}`),
  [],
  "old words, dashes or emoji on screen"
);

const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
assert.ok(!OLD.test(pkg.description), "package.json description");

console.log(`copy: ${all.length} strings in ${FILES.length} files, none of the old words`);
