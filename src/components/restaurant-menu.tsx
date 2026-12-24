"use client";

import { compareDishes } from "@/lib/preferences";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { DishListSkeleton, DishRow, type ScoredItem } from "./dish-row";
import { NoticeBar } from "./notice-bar";
import { errorText, useAddToCart } from "./use-add-to-cart";
import { cn } from "@/lib/utils";

export interface MenuCategory {
  title: string;
  items: ScoredItem[];
}

const sectionId = (i: number) => `menu-section-${i}`;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * A restaurant menu where every dish says how well it fits the person reading
 * it.
 *
 * "Best for you" is the reason this page exists: Swiggy can sort a menu by
 * popularity or price, but not by one person's health details. It flattens
 * every loaded category and ranks by fit, so the top of the list is the answer
 * rather than something to hunt for.
 *
 * The diet switch follows the same rule as the search: for a vegan, a dish that
 * names dairy or egg goes too, not only what Swiggy marks non-veg. Switched off,
 * those dishes are back, marked, and below everything the person can eat.
 */
export function RestaurantMenu({
  restaurantId,
  initial,
  hasMore,
  totalCategories,
  addressMissing,
  defaultVegOnly = false,
  vegan = false,
  dietCheck
}: {
  restaurantId: string;
  initial: MenuCategory[];
  hasMore: boolean;
  /** Swiggy's count of menu sections, when it sends one. */
  totalCategories?: number;
  addressMissing?: boolean;
  /** Starts on veg-only for a vegetarian, vegan or Jain profile. */
  defaultVegOnly?: boolean;
  vegan?: boolean;
  /** What the diet check can't see, said above the list. */
  dietCheck?: string;
}) {
  const [categories, setCategories] = useState(initial);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(hasMore);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sort, setSort] = useState<"menu" | "best">("menu");
  const [vegOnly, setVegOnly] = useState(defaultVegOnly);
  const { add, notice, dismiss } = useAddToCart({
    ready: !addressMissing,
    viewCart: { href: "/cart", label: "Open cart" }
  });
  const [active, setActive] = useState(0);

  const chipScrollRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);

  async function loadMore() {
    if (loading) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/restaurant/${restaurantId}?page=${page + 1}`);
      const data = await res.json().catch(() => null);
      // A failed page used to set `more` to false silently, so the rest of the
      // menu vanished with no way back. Keep the button and offer a retry.
      if (!res.ok || data?.success === false) {
        setLoadError(errorText(data, "Couldn't load the rest of the menu."));
        return;
      }
      if (Array.isArray(data?.categories)) {
        setCategories((c) => [...c, ...data.categories]);
        setPage((p) => p + 1);
        setMore(Boolean(data.has_more));
      } else {
        setMore(false);
      }
    } catch {
      setLoadError("Couldn't reach Swiggy. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  // Confirmations clear themselves; errors stay until dismissed or replaced.
  useEffect(() => {
    if (notice?.tone !== "success") return;
    const t = window.setTimeout(dismiss, 5000);
    return () => window.clearTimeout(t);
  }, [notice, dismiss]);

  const filtered = useMemo(
    () =>
      categories
        .map((c) => ({ ...c, items: vegOnly ? c.items.filter((i) => i.is_veg && !i.diet_conflict) : c.items }))
        .filter((c) => c.items.length > 0),
    [categories, vegOnly]
  );

  const ranked = useMemo(() => {
    const all = filtered.flatMap((c) => c.items);
    // Dishes on the avoid list, and any their diet rules out, rank below every
    // clean one, whatever their score.
    return all.filter((i) => i.glycemic).sort(compareDishes);
  }, [filtered]);

  const totalItems = filtered.reduce((n, c) => n + c.items.length, 0);
  const sectionCount = filtered.length;
  const showSectionNav = sort === "menu" && sectionCount > 1;

  // Track which section is under the sticky bar, so its chip is marked current.
  useEffect(() => {
    if (!showSectionNav) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const first = document.getElementById(sectionId(0));
      if (!first) return;
      // The line sits just past the point where a jump leaves a section, so the
      // chip that was pressed is the one marked, at any text size.
      const line =
        parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) +
        parseFloat(getComputedStyle(first).scrollMarginTop) +
        4;
      let current = 0;
      for (let i = 0; i < sectionCount; i++) {
        const el = document.getElementById(sectionId(i));
        if (!el) continue;
        if (el.getBoundingClientRect().top <= line) current = i;
        else break;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [showSectionNav, sectionCount]);

  // Keep the current chip visible in the horizontally scrolling bar.
  useEffect(() => {
    const bar = chipScrollRef.current;
    const chip = chipRefs.current[active];
    if (!bar || !chip) return;
    const left = chip.offsetLeft - bar.clientWidth / 2 + chip.clientWidth / 2;
    bar.scrollTo({ left: Math.max(0, left), behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [active]);

  function jumpTo(i: number) {
    const el = document.getElementById(sectionId(i));
    if (!el) return;
    el.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    setActive(i);
    // Move focus with the view, so keyboard and screen-reader users land in
    // the section they picked rather than back at the chip.
    el.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }

  const loadedSections = categories.length;
  const sectionProgress =
    typeof totalCategories === "number" && totalCategories > loadedSections
      ? `${loadedSections} of ${totalCategories} sections loaded`
      : null;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div role="group" aria-label="Order dishes by" className="flex gap-2">
          <Toggle active={sort === "menu"} onClick={() => setSort("menu")}>
            Menu order
          </Toggle>
          <Toggle active={sort === "best"} onClick={() => setSort("best")}>
            Best for you
          </Toggle>
        </div>
        <Toggle active={vegOnly} onClick={() => setVegOnly(!vegOnly)}>
          {vegan ? "Vegan only" : "Veg only"}
        </Toggle>
      </div>

      {dietCheck && <p className="mb-4 text-sm text-ink-soft">{dietCheck}</p>}

      {/* Section jump bar. A Swiggy menu runs to dozens of sections; without
          this the only way to reach desserts was to scroll past everything. */}
      {showSectionNav && (
        <nav
          aria-label="Menu sections"
          className="sticky top-[var(--appbar-h)] z-10 -mx-4 mb-4 bg-ground sm:-mx-8 lg:top-[calc(var(--appbar-h)+var(--topnav-h))]"
        >
          <div
            ref={chipScrollRef}
            className="scrollbar-none relative flex gap-2 overflow-x-auto px-4 py-2 sm:px-8"
          >
            {filtered.map((cat, i) => (
              <button
                key={`${cat.title}-${i}`}
                ref={(el) => {
                  chipRefs.current[i] = el;
                }}
                type="button"
                onClick={() => jumpTo(i)}
                aria-current={active === i ? "location" : undefined}
                className={cn("chip shrink-0 gap-1.5 whitespace-nowrap", active === i && "chip-on")}
              >
                <span className="max-w-[14rem] truncate">{cat.title}</span>
                <span className="tabular-nums text-xs">
                  <span className="sr-only">, </span>
                  {cat.items.length}
                  <span className="sr-only"> dishes</span>
                </span>
              </button>
            ))}
          </div>
        </nav>
      )}

      {totalItems === 0 && (
        <EmptyCard
          title={vegOnly ? `No ${vegan ? "vegan" : "vegetarian"} dishes yet` : "This menu came back empty"}
          action={
            vegOnly ? (
              <button type="button" onClick={() => setVegOnly(false)} className="btn-line">
                Show all dishes
              </button>
            ) : null
          }
        >
          {vegOnly
            ? more
              ? "None in the sections loaded so far. Load more of the menu below, or show everything."
              : vegan
                ? "Every dish here is marked non-veg, or names dairy or egg."
                : "This restaurant lists no vegetarian dishes."
            : "Swiggy returned no dishes for this restaurant. It may be updating its menu."}
        </EmptyCard>
      )}

      {sort === "best" && totalItems > 0 ? (
        <>
          <p className="text-sm text-ink-muted mb-3">
            {ranked.length} of {totalItems} dishes could be scored, best fit for your details first. The rest are left out
            here, because GlycoCart does not rank what it can&apos;t score.
            {more && " Only the sections loaded so far are ranked."}
          </p>
          {ranked.length === 0 ? (
            <EmptyCard
              title="Nothing here could be scored"
              action={
                <button type="button" onClick={() => setSort("menu")} className="btn-line">
                  Show menu order
                </button>
              }
            >
              None of the loaded dishes is in the food tables, so there&apos;s no ranking to show. You can still read them
              in menu order.
            </EmptyCard>
          ) : (
            <ol className="plate rows px-2.5 sm:px-4" aria-label="Dishes, best fit first">
              {ranked.map((item, i) => (
                <li key={`${item.id ?? item.name}-${i}`}>
                  <DishRow
                    item={item}
                    rank={item.diet_conflict ? undefined : i + 1}
                    onAdd={add}
                    showKitchen={false}
                    showMenuLink={false}
                  />
                </li>
              ))}
            </ol>
          )}
        </>
      ) : sort === "menu" ? (
        <div className="space-y-7">
          {filtered.map((cat, ci) => (
            <section
              key={`${cat.title}-${ci}`}
              id={sectionId(ci)}
              aria-labelledby={`${sectionId(ci)}-title`}
              className="scroll-mt-[calc(var(--appbar-h)+4.5rem)]"
            >
              <h2
                id={`${sectionId(ci)}-title`}
                tabIndex={-1}
                className="mb-2 flex items-baseline justify-between gap-3 outline-none"
              >
                <span className="min-w-0 text-lg font-semibold">{cat.title}</span>
                <span className="text-xs text-ink-muted tabular-nums shrink-0">
                  {cat.items.length} {cat.items.length === 1 ? "dish" : "dishes"}
                </span>
              </h2>
              <ul className="plate rows px-2.5 sm:px-4">
                {cat.items.map((item, i) => (
                  <li key={`${item.id ?? item.name}-${i}`}>
                    <DishRow item={item} onAdd={add} showKitchen={false} showMenuLink={false} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      {more && (
        <div className="mt-6">
          {loading && (
            <div className="mb-3">
              <DishListSkeleton rows={2} />
            </div>
          )}
          {loadError && (
            <p role="alert" className="text-sm text-rust mb-2">
              {loadError}
            </p>
          )}
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            aria-busy={loading}
            className="btn-line w-full"
          >
            {loading && <Loader2 size={15} className="animate-spin " aria-hidden />}
            {loading ? "Loading more of the menu…" : loadError ? "Try again" : "Load more of the menu"}
          </button>
          {sectionProgress && (
            <p className="text-xs text-ink-muted text-center mt-2 tabular-nums">{sectionProgress}</p>
          )}
        </div>
      )}

      {/* Cart feedback floats above the tab bar. It used to render at the top
          of the menu, out of sight for anyone who had scrolled to a dish. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-h)+0.75rem)] z-30 flex justify-center px-4">
        {notice && <NoticeBar notice={notice} onDismiss={dismiss} />}
      </div>
    </div>
  );
}

function EmptyCard({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="plate p-5 mb-4">
      <p className="font-semibold mb-1">{title}</p>
      <p className="text-sm text-ink-soft">{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function Toggle({
  active,
  onClick,
  children
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("chip", active && "chip-on")}
    >
      {children}
    </button>
  );
}
