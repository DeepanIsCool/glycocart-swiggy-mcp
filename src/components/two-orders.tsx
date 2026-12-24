"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { VegMark } from "./veg-mark";
import { FIT, gramsLine, ordinal } from "@/lib/fit-words";
import { dietCaveat } from "@/lib/preferences";
import type { ConditionId } from "@/lib/profile";
import { DEFAULT_DETAILS, type SampleDetails } from "@/lib/sample/person";
import { loadDetails, saveDetails } from "@/lib/sample/storage";
import { lunchOrders } from "@/lib/sample/two-orders";
import { cn, formatINR } from "@/lib/utils";
import { TONE_TEXT } from "./dish-tone";

const WITH: { id: ConditionId; words: string }[] = [
  { id: "prediabetes", words: "prediabetes" },
  { id: "t2d", words: "type 2 diabetes" },
  { id: "pcos", words: "PCOS" },
  { id: "pcos_ir", words: "PCOS and insulin resistance" },
  { id: "general", words: "no diagnosis" }
];
const EATS: { value: SampleDetails["diet"]; words: string }[] = [
  { value: "Vegetarian", words: "vegetarian" },
  { value: "Vegan", words: "vegan" },
  { value: null, words: "anything" }
];
/** The three that this menu has dishes for. Others show only if picked in the sample. */
const OFFERED = ["Deep fried", "Maida", "Excess dairy"];

const MOVE_MS = 320;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** Rows are one unit of 100 tall on both sides, so a line's ends need no measuring. */
const stroke = (from: number, to: number) => {
  const a = (from - 0.5) * 100;
  const b = (to - 0.5) * 100;
  return `M1.5 ${a}C50 ${a} 50 ${b} 98.5 ${b}`;
};
const stub = (from: number) => {
  const a = (from - 0.5) * 100;
  return `M1.5 ${a}H22M22 ${a - 15}V${a + 15}`;
};

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * A menu in the order the search lists it, joined line by line to the order
 * GlycoCart gives one made-up person. The ranking runs here, in the page, with
 * the same code the signed-in app uses on the server.
 */
export function TwoOrders() {
  const [details, setDetails] = useState<SampleDetails>(DEFAULT_DETAILS);
  const [said, setSaid] = useState("");
  const { listed, ranked, leftOut } = useMemo(() => lunchOrders(details), [details]);
  const order = [...ranked, ...leftOut];
  const place = new Map(order.map((d, i) => [d.id!, i + 1]));

  const rows = useRef(new Map<string, HTMLLIElement>());
  const lines = useRef(new Map<string, SVGPathElement>());
  /** Where each row was, and its place, before the last change. */
  const was = useRef<Map<string, { top: number; place: number }> | null>(null);
  /** Nothing moves until the visitor changes something. */
  const touched = useRef(false);

  // Details picked earlier in this tab, here or in the sample.
  useEffect(() => setDetails(loadDetails()), []);

  function change(next: SampleDetails) {
    touched.current = true;
    setDetails(next);
    saveDetails(next);
    const first = lunchOrders(next).ranked[0];
    setSaid(first ? `${first.name} is first.` : "");
  }

  // Rows and the ends of their lines slide to the new place together. This is
  // the only movement on the page, and it only follows a change.
  useBrowserLayoutEffect(() => {
    const now = new Map<string, { top: number; place: number }>();
    for (const [id, el] of rows.current) now.set(id, { top: el.offsetTop, place: place.get(id)! });
    const before = was.current;
    was.current = now;
    if (!before || !touched.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const gone = new Set(leftOut.map((d) => d.id!));
    const start = performance.now();
    let frame = 0;
    const draw = (time: number) => {
      const p = ease(Math.min(1, Math.max(0, (time - start) / MOVE_MS)));
      for (const [id, to] of now) {
        const from = before.get(id) ?? to;
        const row = rows.current.get(id);
        if (row) row.style.transform = p < 1 ? `translateY(${(from.top - to.top) * (1 - p)}px)` : "";
        const line = lines.current.get(id);
        const at = listed.find((d) => d.id === id)?.listed_at;
        if (line && at && !gone.has(id)) line.setAttribute("d", stroke(at, from.place + (to.place - from.place) * p));
      }
      if (p < 1) frame = requestAnimationFrame(draw);
    };
    draw(start);
    return () => {
      cancelAnimationFrame(frame);
      for (const el of rows.current.values()) el.style.transform = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- everything here follows from `details`
  }, [details]);

  const toggles = [...OFFERED, ...details.avoids.filter((a) => !OFFERED.includes(a))];
  const pick = "picker rounded-[0.625rem] border-0 bg-leaf-pale py-2 pl-3 font-semibold text-leaf cursor-pointer [field-sizing:content]";

  return (
    <section aria-labelledby="orders-heading" className="plate px-3.5 pb-5 pt-4 sm:px-7 sm:pb-6 sm:pt-5">
      <h2 id="orders-heading" className="sr-only">
        One menu, in two orders
      </h2>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-lg font-medium">
        <span>Someone with</span>
        <label>
          <span className="sr-only">Condition</span>
          <select
            value={details.condition}
            onChange={(e) => change({ ...details, condition: e.target.value as ConditionId })}
            className={cn(pick, "min-h-11")}
          >
            {WITH.map((c) => (
              <option key={c.id} value={c.id}>
                {c.words}
              </option>
            ))}
          </select>
        </label>
        <span>who eats</span>
        <label>
          <span className="sr-only">Diet</span>
          <select
            value={details.diet ?? ""}
            onChange={(e) => change({ ...details, diet: (e.target.value || null) as SampleDetails["diet"] })}
            className={cn(pick, "min-h-11")}
          >
            {EATS.map((d) => (
              <option key={d.words} value={d.value ?? ""}>
                {d.words}
              </option>
            ))}
          </select>
        </label>
        <span>and avoids</span>
        <span role="group" aria-label="Foods to avoid" className="flex flex-wrap gap-2">
          {toggles.map((a) => {
            const on = details.avoids.includes(a);
            return (
              <button
                key={a}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  change({ ...details, avoids: on ? details.avoids.filter((x) => x !== a) : [...details.avoids, a] })
                }
                className={cn("chip", on && "chip-on")}
              >
                {a.toLowerCase()}
              </button>
            );
          })}
        </span>
      </div>

      <div className="mt-3 grid lg:grid-cols-[minmax(0,19rem)_minmax(8rem,11rem)_minmax(0,1fr)] lg:gap-x-4">
        <h3 className="section-label hidden lg:col-start-1 lg:block">As the search lists them</h3>
        <h3 className="section-label lg:col-start-3">In the order GlycoCart gives this person</h3>

        <ol className="hidden lg:col-start-1 lg:row-start-2 lg:block" aria-label="As the search lists them">
          {listed.map((d) => (
            <li key={d.id} className="flex h-[3.2rem] items-center gap-2.5">
              <VegMark veg={Boolean(d.is_veg)} />
              <span className="min-w-0 flex-1 truncate text-base font-medium">{d.name}</span>
              <span className="tabular-nums text-ink-muted">{formatINR(d.price ?? 0)}</span>
            </li>
          ))}
        </ol>

        {/* Out of the flow: an svg sizes itself from its viewBox and would set the
            height of the row instead of filling it. */}
        <div className="relative hidden lg:col-start-2 lg:row-start-2 lg:block" aria-hidden="true">
          <svg
            viewBox={`0 0 100 ${listed.length * 100}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            fill="none"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {listed.map((d) => {
              const to = place.get(d.id!)!;
              const out = Boolean(d.diet_conflict);
              const tone = out || !d.glycemic || to === d.listed_at ? "same" : to < d.listed_at ? "up" : "down";
              return (
                <path
                  key={d.id}
                  ref={(el) => {
                    if (el) lines.current.set(d.id!, el);
                    else lines.current.delete(d.id!);
                  }}
                  d={out ? stub(d.listed_at) : stroke(d.listed_at, to)}
                  stroke={`rgb(var(--line-${tone}))`}
                  strokeDasharray={!d.glycemic && !out ? "0.1 7" : undefined}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
        </div>

        <ol className="rows lg:col-start-3 lg:row-start-2" aria-label="In the order GlycoCart gives this person">
          {order.map((d, i) => {
            const out = leftOut.find((x) => x.id === d.id);
            const g = d.glycemic;
            const fit = g ? FIT[g.verdict] : null;
            return (
              <li
                key={d.id}
                ref={(el) => {
                  if (el) rows.current.set(d.id!, el);
                  else rows.current.delete(d.id!);
                }}
                className="flex items-start gap-2.5 bg-plate py-2.5 lg:h-[3.2rem] lg:items-center lg:gap-3 lg:py-0"
              >
                <span className="rank w-6 shrink-0 text-right text-[1.75rem] lg:w-7">{g && !out ? i + 1 : ""}</span>
                <VegMark veg={Boolean(d.is_veg)} className="mt-1 lg:mt-0" />
                <span className="min-w-0 flex-1 lg:flex lg:items-baseline lg:justify-between lg:gap-4">
                  <span className="block text-base font-semibold leading-6">{d.name}</span>
                  <span className="block text-sm text-ink-muted lg:text-right">
                    {out ? (
                      `Left out, ${out.reason}`
                    ) : g ? (
                      <>
                        <span className={cn("font-semibold", TONE_TEXT[fit!.tone])}>{fit!.label}</span>,{" "}
                        {d.avoid_matches.length ? "on the avoid list" : gramsLine(g)}
                      </>
                    ) : (
                      "Not scored, not in the food tables"
                    )}
                    <span className="block lg:hidden">{ordinal(d.listed_at)} in the search</span>
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="mt-3 text-sm text-ink-muted">
        A made-up menu and person, ranked here by the app&apos;s own code. The condition sets how strictly a dish is
        judged; diet and avoided foods change the order. {details.diet && dietCaveat([details.diet])}
      </p>
      <p className="sr-only" role="status">
        {said}
      </p>
    </section>
  );
}
