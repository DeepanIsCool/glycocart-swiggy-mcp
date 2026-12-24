/**
 * The made-up menu must never reach a signed-in person, and the sample must
 * never reach Swiggy, the model or the server.
 *
 * Someone managing diabetes who is shown an invented dish as if it were real is
 * the worst thing this app could do, so which files may use the sample is a
 * list here. Everything else that imports it, directly or through another file,
 * fails.
 *
 * Run: npm run test:sample-isolation
 */
import assert from "node:assert";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { EMPTY_CART, type SampleStore } from "./sample/client";
import { sampleRequest } from "./sample/fetch";
import { DEFAULT_DETAILS, sampleProfile } from "./sample/person";

const SRC = join(process.cwd(), "src");
const rel = (f: string) => relative(SRC, f);

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.tsx?$/.test(f) && !f.endsWith(".test.ts") ? [p] : [];
  });

/** The file an import names, or null for a package. */
function target(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  return [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find(existsSync) ?? null;
}

const imports = new Map<string, string[]>();
for (const file of walk(SRC)) {
  const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  const specs = [...text.matchAll(/(?:from\s*|import\s*\(\s*|import\s*)["']([^"']+)["']/g)].map((m) => m[1]);
  imports.set(file, specs.map((s) => target(file, s)).filter((f): f is string => f !== null));
}
assert.ok(imports.size > 60, `sanity: expected the whole app, found ${imports.size} files`);

const isSample = (f: string) => rel(f).startsWith("lib/sample/");

/** The pages a visitor sees without an account, and the parts only they use. */
const MAY_USE_SAMPLE = [
  "app/page.tsx",
  "app/sample/page.tsx",
  "app/sample/error.tsx",
  "app/dev/preview/page.tsx",
  "components/two-orders.tsx",
  "components/sample-shell.tsx",
  "components/details-panel.tsx",
  "components/connect-error.tsx"
];

const users = [...imports].filter(([f, to]) => !isSample(f) && to.some(isSample)).map(([f]) => rel(f));
assert.deepEqual(
  users.filter((f) => !MAY_USE_SAMPLE.includes(f)),
  [],
  "only the public pages may import the sample"
);

/** Every file a page pulls in, however far down. */
function reach(start: string): Set<string> {
  const seen = new Set<string>();
  const todo = [start];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    todo.push(...(imports.get(f) ?? []));
  }
  return seen;
}

const entries = [...imports.keys()].filter((f) => /(^|\/)(page|layout|loading|error|route|not-found)\.tsx?$/.test(rel(f)));
const publicPages = MAY_USE_SAMPLE.filter((f) => f.startsWith("app/"));
let signedIn = 0;
for (const entry of entries) {
  if (publicPages.includes(rel(entry))) continue;
  signedIn += 1;
  const bad = [...reach(entry)].filter(isSample).map(rel);
  assert.deepEqual(bad, [], `${rel(entry)} pulls in the sample menu`);
}
assert.ok(signedIn >= 20, `sanity: expected the signed-in pages and routes, checked ${signedIn}`);

// The preview route is for development only.
assert.match(
  readFileSync(join(SRC, "app/dev/preview/page.tsx"), "utf8"),
  /NODE_ENV === "production"\) notFound\(\)/,
  "the preview must stay a 404 on the live site"
);

// The other way round: nothing the sample runs may read a key, a cookie or the database.
for (const f of reach(join(SRC, "lib/sample/fetch.ts"))) {
  const text = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.doesNotMatch(text, /process\.env|next\/headers|neondatabase/, `${rel(f)} is shipped to the browser with the sample`);
}

async function main() {
  let network = 0;
  globalThis.fetch = (() => {
    network += 1;
    throw new Error("the sample called fetch");
  }) as typeof fetch;

  let cart = EMPTY_CART;
  const store: SampleStore = { get: () => cart, set: (next) => void (cart = next) };
  const ask = (path: string, init?: RequestInit) =>
    sampleRequest({ profile: sampleProfile(DEFAULT_DETAILS), store }, path, init);

  for (const [path, method] of [
    ["/api/profile", "GET"],
    ["/api/session", "DELETE"],
    ["/api/sessions", "GET"],
    ["/api/models", "POST"],
    ["/api/swiggy/context", "GET"],
    ["/api/chat", "GET"],
    ["https://mcp.swiggy.com/food", "POST"]
  ]) {
    const res = await ask(path, { method });
    assert.equal(res.status, 404, `${method} ${path} must be answered here, with a 404`);
  }
  assert.equal((await ask("/api/cart")).status, 200);
  const unknown = await ask("/api/cart", { method: "POST", body: JSON.stringify({ menuItemId: "not-a-dish" }) });
  assert.equal(unknown.status, 400, "a dish that is not on the made-up menu can't be added");
  assert.equal(network, 0, "nothing in the sample may touch the network");

  console.log(`sample-isolation: ${signedIn} signed-in pages and routes never load the sample; it never calls out`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
