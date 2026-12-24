"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare, ShoppingBag, UtensilsCrossed, ReceiptIndianRupee, User, type LucideIcon } from "lucide-react";
import { BowlMark } from "./bowl-mark";
import { cn } from "@/lib/utils";

interface Tab {
  href: string;
  label: string;
  Icon: LucideIcon;
  /** Other routes that live under this tab, so the bar still shows where you are. */
  also?: string[];
}

// Five tabs is the most that fits legibly at 375px. Settings lost its tab to
// Dine out and is reached from the Profile header instead, so Profile stays
// selected while you are in Settings. A restaurant page is opened from a chat
// result, so it sits under Chat.
const TABS: Tab[] = [
  { href: "/chat", label: "Chat", Icon: MessageSquare, also: ["/restaurant"] },
  { href: "/cart", label: "Cart", Icon: ShoppingBag },
  { href: "/dineout", label: "Eating out", Icon: UtensilsCrossed },
  { href: "/orders", label: "Orders", Icon: ReceiptIndianRupee },
  { href: "/profile", label: "Profile", Icon: User, also: ["/settings"] }
];

const within = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/**
 * The five places in the app: a bar at the bottom of a phone, within reach of a
 * thumb, and a row at the top from 1024px, where a bottom bar stretched across
 * a desk monitor. Heights match `--nav-h` and `--topnav-h` in globals.css.
 */
export function AppNav() {
  const pathname = usePathname() ?? "";

  return (
    <>
      <a
        href="#main"
        className="btn-primary fixed left-3 top-2 z-50 -translate-y-24 focus:translate-y-0 motion-safe:transition-transform"
      >
        Skip to the page
      </a>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 bg-plate pb-[env(safe-area-inset-bottom)] lg:bottom-auto lg:top-0 lg:flex lg:h-16 lg:items-center lg:justify-between lg:border-b lg:border-well lg:px-8 lg:pb-0"
      >
        <span className="hidden items-center gap-2.5 text-lg font-semibold lg:flex">
          <BowlMark className="h-8 w-9" />
          GlycoCart
        </span>
        <ul className="mx-auto flex h-16 max-w-3xl lg:mx-0 lg:h-full lg:gap-1">
          {TABS.map(({ href, label, Icon, also }) => {
            const active = within(pathname, href) || (also ?? []).some((p) => within(pathname, p));
            return (
              <li key={href} className="min-w-0 flex-1 lg:flex-none">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    // The bar over the selected tab is a shape cue, so the tab
                    // does not rely on colour alone.
                    "focus-ring-inset flex h-full flex-col items-center justify-center gap-0.5 border-t-[3px] transition-colors",
                    "lg:flex-row lg:border-b-[3px] lg:border-t-0 lg:px-4 lg:pt-[3px]",
                    active ? "border-leaf text-leaf" : "border-transparent text-ink-muted hover:text-ink"
                  )}
                >
                  <Icon size={20} strokeWidth={active ? 2.3 : 1.9} aria-hidden className="lg:hidden" />
                  <span className="max-w-full truncate px-0.5 text-xs font-semibold lg:text-sm">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
