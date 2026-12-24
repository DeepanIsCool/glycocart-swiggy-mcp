"use client";

import { useRef, useState } from "react";
import { Search, Loader2 } from "lucide-react";
import { DineoutCard, type DineoutRestaurantView } from "./restaurant-card";
import { cn } from "@/lib/utils";

/**
 * Eating out is the hardest case: no menu, no nutrition, and a table booked
 * hours in advance. Dineout gives cuisines but no dishes, so what this adds to
 * the search is which typical dishes of a cuisine suit this person.
 */
const VIBES = ["Rooftop", "Buffet", "North Indian", "Chinese", "Cafe", "Seafood", "Outdoor seating"];

export function DineoutView({ addressLabel }: { addressLabel?: string }) {
  const [query, setQuery] = useState("");
  /** The term the results on screen belong to, which the input may have moved on from. */
  const [searched, setSearched] = useState<string | null>(null);
  const [results, setResults] = useState<DineoutRestaurantView[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What actually fixes the failure: a retry won't help a missing address or a dead session.
  const [fix, setFix] = useState<"address" | "reconnect" | null>(null);
  // Tapping a second vibe before the first answered let the slower, older
  // response overwrite the newer one. Only the latest request may land.
  const requestId = useRef(0);

  async function search(q: string) {
    const term = q.trim();
    if (!term) return;
    const mine = ++requestId.current;
    setQuery(term);
    setSearched(term);
    setLoading(true);
    setError(null);
    setFix(null);
    try {
      const res = await fetch(`/api/dineout?q=${encodeURIComponent(term)}`);
      const data = await res.json().catch(() => null);
      if (mine !== requestId.current) return;
      if (!res.ok) setFix(data?.needsAddress ? "address" : data?.reconnect ? "reconnect" : null);
      if (!res.ok) throw new Error(typeof data?.error === "string" ? data.error : "Dineout search failed.");
      setResults(Array.isArray(data?.restaurants) ? data.restaurants : []);
    } catch (err) {
      if (mine !== requestId.current) return;
      setError(err instanceof Error ? err.message : "Dineout search failed.");
      setResults(null);
    } finally {
      if (mine === requestId.current) setLoading(false);
    }
  }

  const count = results?.length ?? 0;

  return (
    <div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          search(query);
        }}
        className="flex items-center gap-2 mb-3"
      >
        <label className="flex-1 min-w-0 flex items-center gap-2 bg-plate border-[1.5px] border-edge rounded-xl px-4 min-h-12 focus-within:border-leaf transition-colors">
          <Search size={15} className="text-ink-muted shrink-0" aria-hidden />
          <span className="sr-only">Search Dineout restaurants</span>
          <input
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cuisine, area or vibe"
            className="bg-transparent border-none outline-none text-base flex-1 min-w-0 placeholder:text-ink-muted"
          />
        </label>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          aria-label="Search"
          className="btn-primary size-12 shrink-0 !p-0"
        >
          {loading ? (
            <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden />
          ) : (
            <Search size={16} aria-hidden />
          )}
        </button>
      </form>

      {/* One scrolling row, as food apps do it. Wrapped, seven chips took three
          rows of a phone screen before the first result. */}
      <div
        role="group"
        aria-label="Suggested searches"
        className="-mx-4 sm:-mx-8 mb-4 flex gap-2 overflow-x-auto px-4 sm:px-8 py-1 scrollbar-none"
      >
        {VIBES.map((v) => {
          const current = searched === v;
          return (
            <button
              key={v}
              type="button"
              onClick={() => search(v)}
              aria-pressed={current}
              className={cn("chip shrink-0 whitespace-nowrap", current && "chip-on")}
            >
              {v}
            </button>
          );
        })}
      </div>

      {addressLabel && (
        <p className="text-xs text-ink-muted mb-4 line-clamp-1">Searching near {addressLabel}</p>
      )}

      {/* Screen readers hear the outcome of a search; sighted users see it. */}
      <p role="status" aria-live="polite" className="sr-only">
        {loading
          ? "Searching Dineout"
          : error
            ? ""
            : results
              ? `${count} ${count === 1 ? "place" : "places"} for ${searched ?? ""}`
              : ""}
      </p>

      {error && !loading && (
        <div className="plate p-5 mb-4" role="alert">
          <p className="font-semibold mb-1">Search didn&apos;t go through</p>
          <p className="text-sm text-ink-muted">{error}</p>
          {fix === "address" && (
            <a href="/settings" className="btn-primary mt-4">
              Pick an address in Settings
            </a>
          )}
          {fix === "reconnect" && (
            <a href="/api/auth/swiggy/login" className="btn-primary mt-4">
              Reconnect Swiggy
            </a>
          )}
          {searched && !fix && (
            <button
              type="button"
              onClick={() => search(searched)}
              className="btn-line mt-4"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {/* Two round-trips to Swiggy, searching then enriching, so the wait is
          real and the page must not just go blank. Old results are hidden
          meanwhile, so they never sit under the new search term. */}
      {loading && (
        <div className="space-y-2" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="plate p-3 flex items-start gap-3">
              <span className="size-16 rounded-xl bg-well shrink-0 motion-safe:animate-pulse" />
              <span className="flex-1 space-y-2 pt-1">
                <span className="block h-3.5 w-2/3 rounded skeleton" />
                <span className="block h-3 w-1/2 rounded skeleton" />
                <span className="block h-3 w-1/3 rounded skeleton" />
              </span>
            </div>
          ))}
        </div>
      )}

      {results === null && !loading && !error && (
        <div className="plate p-6">
          <p className="font-semibold mb-1">Look for a place to eat out</p>
          <p className="text-sm text-ink-muted">
            Search a cuisine or a vibe. Each result opens to show which typical dishes of that
            cuisine suit you, and which are the hardest fit.
          </p>
        </div>
      )}

      {!loading && results?.length === 0 && (
        <div className="plate p-5">
          <p className="font-semibold mb-1">Nothing matched &ldquo;{searched}&rdquo;</p>
          <p className="text-sm text-ink-muted">
            Try a broader term, a cuisine rather than a dish, or one of the suggestions above.
          </p>
        </div>
      )}

      {!loading && results && results.length > 0 && (
        <>
          <p className="text-xs text-ink-muted mb-2 tabular-nums">
            {count} {count === 1 ? "place" : "places"} for &ldquo;{searched}&rdquo;
          </p>
          <ul className="space-y-2">
            {results.map((r) => (
              <li key={r.id}>
                <DineoutCard r={r} />
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-muted mt-5">
            The dishes are typical of each cuisine, not read from this kitchen. GlycoCart
            doesn&apos;t book tables: Swiggy&apos;s live booking API has no cancel, so you book in the
            Swiggy app.
          </p>
        </>
      )}
    </div>
  );
}
