import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { SettingsView } from "./settings-view";

/**
 * Settings has no tab of its own; it is pushed from Profile, so it gets a back
 * control rather than leaving the tab bar as the only way out. The bar is inside
 * <main> and comes after the navigation: above it, a wide screen's top bar
 * covered the title, and the first Tab stop was a link nobody could see.
 */
export function SettingsScreen({ addressId, addressLabel }: { addressId?: string; addressLabel?: string }) {
  return (
    <main id="main" className="app-scroll">
      <header className="app-bar">
        <Link href="/profile" className="app-bar-action" aria-label="Back to Profile">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1 className="text-base font-semibold">Settings</h1>
        <span className="size-11" aria-hidden />
      </header>
      <div className="px-4 pt-6 sm:px-8">
        <SettingsView currentAddressId={addressId} currentAddressLabel={addressLabel} />
      </div>
    </main>
  );
}
