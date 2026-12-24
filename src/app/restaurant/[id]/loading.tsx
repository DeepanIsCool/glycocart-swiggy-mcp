import { AppNav } from "@/components/app-nav";
import { DishListSkeleton } from "@/components/dish-row";
import { BackButton } from "./back-button";

/**
 * Shown while the server fetches and scores the first page of a menu, which
 * is a Swiggy round-trip plus an estimate per dish. Without it a tap on a
 * restaurant looked like nothing happened. The blocks follow the real layout
 * (header, filters, section chips, dish rows) so nothing jumps when it lands.
 */
export default function RestaurantLoading() {
  const block = "skeleton";
  return (
    <>
      <AppNav />
      <main id="main" className="app-scroll" aria-busy="true">
        <header className="app-bar">
          <BackButton />
          <span className="flex-1 text-center text-sm font-semibold text-ink-muted">Menu</span>
          <span className="size-11 shrink-0" aria-hidden />
        </header>

        <div className="px-4 sm:px-8 pt-6">
          <div className="max-w-2xl mx-auto">
            <p role="status" className="sr-only">
              Loading the menu
            </p>
            <div aria-hidden>
              <div className="flex items-start gap-4">
                <span className={`size-20 rounded-2xl shrink-0 ${block}`} />
                <span className="flex-1 space-y-2.5 pt-1">
                  <span className={`block h-7 w-3/4 rounded ${block}`} />
                  <span className={`block h-3.5 w-1/2 rounded ${block}`} />
                  <span className={`block h-3 w-2/3 rounded ${block}`} />
                </span>
              </div>

              <span className={`block h-3 w-full rounded mt-5 ${block}`} />
              <span className={`block h-3 w-4/5 rounded mt-2 mb-5 ${block}`} />

              <div className="flex gap-2 mb-4">
                {["w-28", "w-28", "w-20"].map((w, i) => (
                  <span key={i} className={`h-11 rounded-[0.625rem] ${w} ${block}`} />
                ))}
              </div>

              <DishListSkeleton rows={4} />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
