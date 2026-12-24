"use client";

import { Fragment, useId, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Star, Store, ChevronRight, ChevronDown, Tag } from "lucide-react";
import { cn } from "@/lib/utils";

/** A delivery restaurant from search_restaurants. */
export interface ScoredRestaurant {
  id?: string;
  name: string;
  cuisines?: string[];
  rating?: number;
  total_ratings?: string;
  cost_for_two?: string;
  area?: string;
  distance_km?: number;
  delivery_time?: string;
  image_url?: string | null;
  is_open?: boolean;
}

const IMAGE_SIZE = {
  sm: { box: "size-16 rounded-xl", px: "64px", icon: 20 },
  lg: { box: "size-20 rounded-2xl", px: "80px", icon: 24 }
} as const;

/**
 * Restaurant photo with a fixed square box, so a slow or missing image never
 * shifts the text beside it. A failed load falls back to a neutral storefront
 * mark instead of a broken-image glyph. Failure is tracked per URL, so a card
 * reused for a different restaurant tries its new image.
 */
export function RestaurantImage({
  src,
  size = "sm",
  muted = false
}: {
  src?: string | null;
  size?: keyof typeof IMAGE_SIZE;
  /** Desaturate, for a restaurant that is closed right now. */
  muted?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const s = IMAGE_SIZE[size];
  const show = Boolean(src) && failedSrc !== src;
  return (
    <span
      className={cn(
        "relative shrink-0 overflow-hidden bg-well flex items-center justify-center",
        s.box
      )}
    >
      {show ? (
        <Image
          src={src!}
          alt=""
          fill
          sizes={s.px}
          className={cn("object-cover", muted && "grayscale")}
          onError={() => setFailedSrc(src ?? null)}
        />
      ) : (
        <Store size={s.icon} className="text-ink-muted" aria-hidden />
      )}
    </span>
  );
}

function Rating({ value, count }: { value?: number; count?: string | number }) {
  if (typeof value !== "number" || !(value > 0)) return null;
  const countText = typeof count === "number" ? count.toLocaleString("en-IN") : count;
  return (
    <span className="inline-flex items-center gap-1 shrink-0 text-xs">
      <Star size={13} className="fill-ink-soft text-ink-soft" aria-hidden />
      <span className="sr-only">Rated </span>
      <span className="tabular-nums font-medium text-ink-soft">{value}</span>
      {countText ? (
        <span className="text-ink-muted">
          <span className="sr-only">from </span>({countText})
        </span>
      ) : null}
    </span>
  );
}

/**
 * Swiggy sends SLA strings shouting ("40-50 MINS"). Lower-case only the unit
 * so the numbers are untouched.
 */
function formatDeliveryTime(t: string) {
  return t.replace(/\bMINS?\b/g, (m) => m.toLowerCase());
}

/**
 * A row of facts with commas between them. Empty entries are dropped, so a
 * restaurant with no cost or area never shows a stray comma.
 */
function Facts({ items, className }: { items: ReactNode[]; className?: string }) {
  const shown = items.filter((x) => x !== null && x !== undefined && x !== false && x !== "");
  if (shown.length === 0) return null;
  return (
    <span className={cn("block text-xs text-ink-muted", className)}>
      {shown.map((node, i) => (
        <Fragment key={i}>
          {i > 0 && ", "}
          {node}
        </Fragment>
      ))}
    </span>
  );
}

function areaText(area?: string, distance?: string) {
  if (!area) return null;
  return distance ? `${area}, ${distance}` : area;
}

function ClosedLabel() {
  return <span className="font-semibold text-rust">Closed now</span>;
}

/**
 * A delivery restaurant, as a row on a plate. Tapping opens its full menu, where every dish is
 * ranked. That is the reason to have a restaurant surface at all.
 *
 * A closed restaurant still opens: its menu and scores are worth reading, and
 * the menu screen says plainly that it is closed. It used to be a dead card at
 * 60% opacity, which also dropped its text below AA contrast.
 */
export function RestaurantCard({ r }: { r: ScoredRestaurant }) {
  const closed = r.is_open === false;
  const linkable = Boolean(r.id);
  const body = (
    <>
      <RestaurantImage src={r.image_url} muted={closed} />
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span className="min-w-0 flex-1 text-base font-semibold leading-6 line-clamp-2">{r.name}</span>
          <Rating value={r.rating} count={r.total_ratings} />
        </span>
        {r.cuisines && r.cuisines.length > 0 && (
          <span className="text-xs text-ink-muted mt-0.5 line-clamp-1">{r.cuisines.join(", ")}</span>
        )}
        <Facts
          className="mt-1.5"
          items={[
            closed && <ClosedLabel key="closed" />,
            r.delivery_time && (
              <span key="eta" className="tabular-nums text-ink-soft">
                {formatDeliveryTime(r.delivery_time)}
              </span>
            ),
            r.cost_for_two,
            areaText(r.area, typeof r.distance_km === "number" ? `${r.distance_km} km` : undefined)
          ]}
        />
      </span>
      {linkable && <ChevronRight size={16} className="text-ink-muted shrink-0 self-center" aria-hidden />}
    </>
  );

  const className = cn(
    "flex w-full items-start gap-3 rounded-xl px-1 py-2 text-left",
    linkable && "transition-colors hover:bg-ink/[0.035]"
  );

  if (!linkable) return <div className={className}>{body}</div>;
  return (
    <Link href={`/restaurant/${r.id}`} className={className}>
      {body}
    </Link>
  );
}

/**
 * The header block on a restaurant's menu screen: photo, name, and the facts a
 * person scans before reading a menu (open or not, rating, delivery time,
 * cost). Lives here so it shares the image fallback and fact formatting with
 * the list card.
 */
export function RestaurantHeader({ r }: { r: ScoredRestaurant }) {
  const closed = r.is_open === false;
  return (
    <header className="flex items-start gap-4">
      <RestaurantImage src={r.image_url} size="lg" muted={closed} />
      <div className="min-w-0 flex-1">
        <h1 className="display text-3xl break-words">{r.name}</h1>
        {r.cuisines && r.cuisines.length > 0 && (
          <p className="text-sm text-ink-muted mt-1">{r.cuisines.join(", ")}</p>
        )}
        <Facts
          className="mt-2"
          items={[
            typeof r.rating === "number" && r.rating > 0 && (
              <Rating key="rating" value={r.rating} count={r.total_ratings} />
            ),
            r.delivery_time && (
              <span key="eta" className="tabular-nums text-ink-soft">
                {formatDeliveryTime(r.delivery_time)}
              </span>
            ),
            r.cost_for_two,
            areaText(r.area)
          ]}
        />
      </div>
    </header>
  );
}

/** A Dineout restaurant, with the ordering brief built from its cuisines. */
export interface DineoutRestaurantView {
  id: string;
  name: string;
  cuisines?: string[];
  rating?: number;
  rating_count?: number;
  cost_for_two?: string;
  area?: string;
  distance?: string;
  image_url?: string | null;
  highlights?: string[];
  offers?: string[];
  brief?: {
    cuisines_used: string[];
    easier: { name: string; carbs_g: number }[];
    harder: { name: string; carbs_g: number }[];
    note: string;
  } | null;
}

export function DineoutCard({ r }: { r: DineoutRestaurantView }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="plate overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "focus-ring-inset flex w-full items-start gap-3 p-3 text-left transition-colors hover:bg-ink/[0.035]",
          open ? "rounded-t-[1.25rem]" : "rounded-[1.25rem]"
        )}
      >
        <RestaurantImage src={r.image_url} />
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-2">
            <span className="min-w-0 flex-1 text-base font-semibold leading-6 line-clamp-2">{r.name}</span>
            <Rating value={r.rating} count={r.rating_count} />
          </span>
          {r.cuisines && r.cuisines.length > 0 && (
            <span className="text-xs text-ink-muted mt-0.5 line-clamp-1">{r.cuisines.join(", ")}</span>
          )}
          <Facts className="mt-1.5" items={[r.cost_for_two, areaText(r.area, r.distance)]} />
          {r.offers && r.offers.length > 0 && (
            <span className="flex items-center gap-1 mt-1.5 text-xs text-ink-soft min-w-0">
              <Tag size={14} className="shrink-0" aria-hidden />
              <span className="truncate">{r.offers[0]}</span>
              {r.offers.length > 1 && (
                <span className="shrink-0 text-ink-muted">
                  +{r.offers.length - 1}
                  <span className="sr-only"> more offers</span>
                </span>
              )}
            </span>
          )}
        </span>
        <ChevronDown
          size={16}
          aria-hidden
          className={cn(
            "text-ink-muted shrink-0 self-center transition-transform duration-200",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div id={panelId} className="mx-3 space-y-3 border-t border-well py-3">
          {r.highlights && r.highlights.length > 0 && (
            <p className="text-sm text-ink-soft">Listed for: {r.highlights.join(", ")}.</p>
          )}

          {/* Dineout has no menu, so this is about the cuisine, scored for this
              person. The heading names the cuisine so it never reads as this
              kitchen's dishes. */}
          {r.brief ? (
            <div>
              <p className="text-sm font-semibold">Typical {r.brief.cuisines_used.join(" and ")} dishes, for you</p>
              <BriefRow label="Easier for you" items={r.brief.easier} />
              <BriefRow label="Harder for you" items={r.brief.harder} />
              <p className="mt-3 max-w-prose text-xs text-ink-muted">{r.brief.note}</p>
            </div>
          ) : (
            <p className="text-sm text-ink-soft">
              GlycoCart has no typical dishes for this cuisine, so it says nothing about what to order.
            </p>
          )}

          <p className="max-w-prose text-xs text-ink-muted">
            GlycoCart doesn&apos;t book tables, because Swiggy&apos;s live booking API has no cancel. You book in the
            Swiggy app.
          </p>
        </div>
      )}
    </div>
  );
}

function BriefRow({ label, items }: { label: string; items: { name: string; carbs_g: number }[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-2.5">
      <p className="section-label">{label}</p>
      <ul className="rows mt-0.5">
        {items.map((i) => (
          <li key={i.name} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
            <span className="min-w-0">{i.name}</span>
            <span className="shrink-0 tabular-nums text-ink-soft">about {i.carbs_g} g carbs</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
