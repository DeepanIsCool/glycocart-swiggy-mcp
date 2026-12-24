"use client";

import { useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronDown, Plus } from "lucide-react";
import { TONE_TEXT } from "./dish-tone";
import { RiseCurve } from "./rise-curve";
import { VegMark } from "./veg-mark";
import { FIT, gramsLine, listWords, ordinal, type Verdict } from "@/lib/fit-words";
import { formatINR, cn } from "@/lib/utils";

/** One dish as the server scored it for the signed-in person. */
export interface ScoredItem {
  id?: string;
  name: string;
  price?: number;
  is_veg?: boolean;
  image_url?: string | null;
  restaurant_id?: string;
  restaurant_name?: string;
  rating?: string | number;
  total_ratings?: string;
  in_stock?: boolean;
  has_options?: boolean;
  is_bestseller?: boolean;
  /** Its place in the search as it came back. Older saved chats don't have it. */
  listed_at?: number;
  /** Entries from the person's own avoid list that this dish's name matches. */
  avoid_matches?: string[];
  /** Ingredients in the name that the stated diet leaves out, to be checked. */
  diet_flags?: string[];
  /** Their stated diet rules this dish out. Lists leave these out; a full menu can show them. */
  diet_conflict?: boolean;
  /** Why it does: "dairy or egg in the name". */
  diet_reason?: string;
  glycemic: {
    predicted_peak_mg_dl: number;
    match_score: number;
    verdict: Verdict;
    calories: number;
    carbs_g: number;
    protein_g: number;
    fiber_g: number;
    estimate_confidence: "matched" | "archetype";
    estimate_basis: string;
    curve: { t: number; mgDl: number }[];
  } | null;
}

/** "composition table match: Dal Tadka" and "category estimate: rice-based main", as sentences. */
function basisSentence(basis: string, confidence: "matched" | "archetype") {
  const what = basis.replace(/^[^:]*:\s*/, "");
  return confidence === "matched"
    ? `Matched by name to ${what} in the food tables.`
    : `Not in the food tables by name, so these are the figures for its kind of dish: ${what}. This kitchen's recipe may differ.`;
}

/**
 * One dish in a list on a plate. The whole left side opens the working behind
 * the fit; the button on the right adds the dish.
 */
export function DishRow({
  item,
  rank,
  showPlace = false,
  showKitchen = true,
  showMenuLink = true,
  onAdd
}: {
  item: ScoredItem;
  /** Its place in the ranking. A dish that can't be scored has none. */
  rank?: number;
  /** Say where the search had listed it. */
  showPlace?: boolean;
  /** Off on the restaurant's own page, where every dish has the same one. */
  showKitchen?: boolean;
  showMenuLink?: boolean;
  onAdd?: (item: ScoredItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const panelId = useId();
  const g = item.glycemic;
  const fit = g ? FIT[g.verdict] : null;
  const outOfStock = item.in_stock === false;
  const avoid = item.avoid_matches ?? [];
  const flags = item.diet_flags ?? [];

  // Both ids go to the cart. A dish without its own id showed the button and
  // then failed with "Invalid cart request".
  const canAdd = Boolean(onAdd && item.restaurant_id && item.id && !outOfStock);

  const under = [
    showKitchen && item.restaurant_name,
    showPlace && item.listed_at ? `${ordinal(item.listed_at)} in the search` : null,
    item.rating ? `rated ${item.rating}` : null,
    item.is_bestseller ? "bestseller here" : null
  ].filter(Boolean) as string[];

  return (
    <div className="py-1.5">
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 items-start gap-2 rounded-xl py-2 pl-0.5 pr-1 text-left hover:bg-ink/[0.035] transition-colors sm:gap-2.5"
        >
          {rank !== undefined && (
            <span className="rank min-w-5 shrink-0 pt-px text-right text-[1.75rem] sm:min-w-6">
              <span className="sr-only">Place </span>
              {rank}
            </span>
          )}
          {item.image_url && !imgFailed && (
            <span className={cn("relative size-14 shrink-0 overflow-hidden rounded-xl bg-well", outOfStock && "opacity-50 grayscale")}>
              <Image
                src={item.image_url}
                alt=""
                fill
                sizes="56px"
                className="object-cover"
                onError={() => setImgFailed(true)}
              />
            </span>
          )}

          <span className="min-w-0 flex-1">
            <span className="flex items-start gap-2">
              {item.is_veg !== undefined && <VegMark veg={item.is_veg} className="mt-1" />}
              <span className="min-w-0 break-words text-base font-semibold leading-6">{item.name}</span>
            </span>

            <span className="mt-0.5 block text-xs text-ink-muted">
              {/* A dish they don't eat is no fit at all, however few carbs it has. */}
              {item.diet_conflict && (
                <span className="font-semibold text-rust">
                  Not for your diet{item.diet_reason ? `, ${item.diet_reason}` : ""}.{" "}
                </span>
              )}
              {g ? (
                <>
                  {!item.diet_conflict && (
                    <>
                      <span className={cn("font-semibold", TONE_TEXT[fit!.tone])}>{fit!.label}.</span>{" "}
                    </>
                  )}
                  {gramsLine(g)}.
                </>
              ) : (
                "Not scored: its name is not in the food tables."
              )}
              <ChevronDown
                size={17}
                aria-hidden
                className={cn("ml-0.5 inline-block align-[-0.2em] transition-transform duration-200", open && "rotate-180")}
              />
            </span>

            {under.length > 0 && <span className="block text-xs text-ink-muted">{under.join(", ")}</span>}
            {avoid.length > 0 && (
              <span className="block text-xs text-rust">On the avoid list: {listWords(avoid)}</span>
            )}
            {flags.length > 0 && (
              <span className="block text-xs text-turmeric">The name says {listWords(flags)}. Check with the kitchen.</span>
            )}
            {outOfStock && <span className="block text-xs font-semibold text-rust">Out of stock</span>}
          </span>
        </button>

        <div className="flex shrink-0 flex-col items-end gap-1 pb-1.5 pr-1 pt-2">
          <span className="text-base font-semibold leading-6 tabular-nums">
            {typeof item.price === "number" && item.price > 0 ? (
              <>
                {item.has_options && <span className="text-xs font-normal text-ink-muted">from </span>}
                {formatINR(item.price)}
              </>
            ) : (
              <span className="text-xs font-normal text-ink-muted">No price</span>
            )}
          </span>
          {canAdd && (
            <button
              type="button"
              onClick={() => onAdd!(item)}
              aria-label={`Add ${item.name} to the cart`}
              className="inline-flex size-11 items-center justify-center rounded-xl bg-leaf-pale text-leaf transition-colors hover:bg-leaf hover:text-on-fill"
            >
              <Plus size={21} strokeWidth={2.6} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {open && (
        <div id={panelId} className="px-1 pb-3 pt-1">
          {g ? (
            <>
              <dl className="flex flex-wrap gap-x-7 gap-y-2 border-t border-well py-3">
                <Figure label="energy" value={`${g.calories} kcal`} />
                <Figure label="carbs" value={`${g.carbs_g} g`} />
                <Figure label="protein" value={`${g.protein_g} g`} />
                <Figure label="fibre" value={`${g.fiber_g} g`} />
              </dl>
              <p className="border-t border-well pt-3 text-sm font-semibold">How this was estimated</p>
              <p className="mb-3 mt-1 max-w-prose text-sm text-ink-soft">
                {basisSentence(g.estimate_basis, g.estimate_confidence)} It scores {g.match_score} out of 100 for these
                details.
              </p>
              <RiseCurve curve={g.curve} peak={g.predicted_peak_mg_dl} />
            </>
          ) : (
            <p className="max-w-prose border-t border-well pt-3 text-sm text-ink-soft">
              GlycoCart did not recognise this dish well enough to estimate it, and it does not guess. Treat it as
              unknown.
            </p>
          )}

          {item.restaurant_id && showMenuLink && (
            <Link href={`/restaurant/${item.restaurant_id}`} className="btn-ghost -ml-3 mt-2">
              See the full menu <ArrowRight size={17} aria-hidden />
            </Link>
          )}

          {onAdd && !canAdd && !outOfStock && (
            <p className="mt-3 text-sm text-ink-soft">
              {item.restaurant_id
                ? "Swiggy sent no id for this dish, so it can't be added from here. Open the full menu to add it."
                : "Swiggy sent no restaurant for this dish, so it can't be added from here. Open the restaurant to add it."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-base font-semibold tabular-nums leading-6">{value}</dd>
    </div>
  );
}

/**
 * Rows in the footprint of the real ones while a search is running. The shape
 * of the answer is known, so the layout doesn't jump when it lands.
 */
export function DishListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="plate rows px-3 sm:px-4" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-start gap-3 py-3.5">
          <span className="skeleton h-7 w-5 shrink-0 rounded" />
          <span className="min-w-0 flex-1 space-y-2.5 pt-1">
            <span className="skeleton block h-4 w-2/5 rounded" />
            <span className="skeleton block h-3.5 w-3/5 rounded" />
          </span>
          <span className="skeleton size-11 shrink-0 rounded-xl" />
        </div>
      ))}
    </div>
  );
}
