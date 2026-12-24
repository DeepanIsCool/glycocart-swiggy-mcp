import type { Metadata } from "next";
import Link from "next/link";
import type { Client } from "@modelcontextprotocol/client";
import { BowlMark } from "@/components/bowl-mark";
import { ConnectError } from "@/components/connect-error";
import { TwoOrders } from "@/components/two-orders";
import { DEFAULT_DETAILS, sampleProfile } from "@/lib/sample/person";
import { buildToolset, FORBIDDEN_TOOLS } from "@/lib/tools";
import { TOOL_WORDS, WITHHELD_WORDS } from "@/lib/tool-words";

/**
 * Opens on what the product does: one menu, in the order Swiggy's search would
 * list it and in the order one person would get it. The page is static; the
 * only thing that depends on the address, a failed sign-in, is read in the
 * browser by `ConnectError`.
 */

export const metadata: Metadata = {
  title: { absolute: "GlycoCart: a Swiggy cart to suit your health details" },
  alternates: { canonical: "/" }
};

const SOURCE = "https://github.com/DeepanIsCool/glycocart-swiggy-mcp";
const LOGIN = "/api/auth/swiggy/login";

/** The tool names the agent is really handed, read from the code when the site is built. */
function toolGroups() {
  const nobody = {} as Client;
  const profile = sampleProfile(DEFAULT_DETAILS);
  const food = Object.keys(buildToolset(profile, nobody));
  const extra = (tools: object) => Object.keys(tools).filter((name) => !food.includes(name));
  return [
    { title: "Food", names: food },
    { title: "Groceries", names: extra(buildToolset(profile, nobody, nobody, null)) },
    { title: "Eating out", names: extra(buildToolset(profile, nobody, null, nobody)) }
  ];
}

export default function LandingPage() {
  const groups = toolGroups();
  const total = groups.reduce((n, g) => n + g.names.length, 0);

  return (
    <div className="mx-auto max-w-[75rem] px-4 sm:px-8 lg:px-10">
      <header className="flex min-h-[4.25rem] flex-wrap items-center justify-between gap-x-3">
        <span className="flex items-center gap-2.5">
          <BowlMark />
          <span className="text-xl font-semibold">GlycoCart</span>
        </span>
        <nav aria-label="Main" className="-mx-3 flex flex-wrap">
          <a href={SOURCE} className="btn-ghost !text-base">
            Source
          </a>
          <a href={LOGIN} aria-describedby="sign-in-note" className="btn-ghost !text-base">
            Sign in
          </a>
        </nav>
      </header>

      <main>
        <div className="grid items-end gap-x-14 gap-y-5 pb-7 pt-5 lg:grid-cols-[minmax(0,1fr)_24rem] lg:pb-8 lg:pt-7">
          <h1 className="display max-w-[15ch] text-[2.75rem] leading-[1] sm:text-[3.75rem] lg:text-[4.25rem] lg:leading-[0.98]">
            A Swiggy cart to suit your health details
          </h1>
          <div id="sign-in" className="scroll-mt-40">
            <p className="max-w-prose text-lg text-ink-soft">
              An agent that searches Swiggy, ranks the dishes for you and fills the cart. It cannot order or pay.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/sample?ask=lunch" className="btn-primary">
                Watch a sample run
              </Link>
              <a href={LOGIN} aria-describedby="sign-in-note" className="btn-line">
                Sign in with Swiggy
              </a>
            </div>
            <p id="sign-in-note" className="mt-3 max-w-prose text-sm text-ink-muted">
              Signing in needs a Swiggy account. GlycoCart then reads your saved addresses, recent orders and cart, and
              builds a cart that you check out yourself.
            </p>
          </div>
        </div>

        <ConnectError />
        <TwoOrders />

        <section aria-labelledby="stops" className="grid gap-x-16 gap-y-8 pb-4 pt-16 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:pt-24">
          <div>
            <h2 id="stops" className="display text-3xl sm:text-4xl">
              It will not place your order.
            </h2>
            <div className="mt-4 space-y-4 text-base text-ink-soft">
              <p>
                A Swiggy order cannot be cancelled through the API. Once it is placed, the only way out is phoning Swiggy
                on{" "}
                <a href="tel:08067466729" className="whitespace-nowrap underline underline-offset-4">
                  080-67466729
                </a>
                . So GlycoCart builds a real cart on your account, shows the price with estimated carbs and calories, and
                then stops. You press the last button yourself, in Swiggy.
              </p>
              <p>
                This is not a rule the agent has been asked to follow. The tools that order, pay or book are never given
                to it, and a test in the repository fails if anyone adds one. Table bookings stop the same way, because
                Swiggy&apos;s live booking API has no cancel either.
              </p>
            </div>
          </div>

          <div className="grid gap-x-10 gap-y-8 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]">
            <div>
              <h3 className="text-lg font-semibold">What the agent can call</h3>
              <p className="text-sm text-ink-muted">{total} tools, listed from the code.</p>
              {groups.map((g) => (
                <div key={g.title} className="mt-3.5">
                  <h4 className="section-label">{g.title}</h4>
                  <p className="text-sm text-ink-soft">{g.names.map((n) => TOOL_WORDS[n]?.can ?? n).join(". ")}.</p>
                </div>
              ))}
            </div>
            <div>
              <h3 className="text-lg font-semibold">What it is never given</h3>
              <p className="text-sm text-ink-muted">{FORBIDDEN_TOOLS.length} tools, held to by a test.</p>
              <ul className="mt-3.5 text-sm">
                {FORBIDDEN_TOOLS.map((n) => (
                  <li key={n} className="flex items-center gap-2.5 py-1 text-ink-soft">
                    <svg viewBox="0 0 22 16" className="h-4 w-[1.375rem] shrink-0" aria-hidden="true">
                      <path
                        d="M2 8h16M18 3v10"
                        stroke="rgb(var(--line-same))"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                    {WITHHELD_WORDS[n]}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="numbers"
          className="grid gap-x-16 gap-y-3 pb-16 pt-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:pt-16"
        >
          <h2 id="numbers" className="display text-2xl sm:text-3xl">
            Where the numbers come from
          </h2>
          <div className="max-w-prose space-y-4 text-base text-ink-soft">
            <p>
              Swiggy publishes no per-dish nutrition, so nothing here is read off a label. Carbs, fibre, protein and fat
              are estimated from the dish name, using Indian food composition tables. A formula then ranks the dishes with
              your questionnaire answers: your condition, your diet, and the foods you avoid or do well with.
            </p>
            <p>
              Every figure is an estimate. A dish it cannot recognise is marked as not scored rather than guessed at. It
              is a lifestyle tool, not a diagnostic one, and not medical advice. Talk to your clinician before changing
              how you manage your condition.
            </p>
          </div>
        </section>
      </main>

      <footer className="flex flex-wrap justify-between gap-x-8 gap-y-1 border-t border-edge/40 py-6 text-sm text-ink-muted">
        <p>Built by Deepan Sadhukhan for Swiggy Builders Club.</p>
        <p>Runs on Swiggy&apos;s production MCP over OAuth 2.1.</p>
      </footer>
    </div>
  );
}
