"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** What just happened to the cart, and the one thing to do about it. */
export interface Notice {
  tone: "success" | "error";
  text: string;
  action?: { href: string; label: string } | { onPress: () => void; label: string };
}

export function NoticeBar({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  const action = notice.action;
  const link = "btn-ghost shrink-0 !text-ink underline underline-offset-4";
  return (
    <div
      role={notice.tone === "error" ? "alert" : "status"}
      className="pointer-events-auto flex w-full max-w-3xl items-center gap-1 rounded-xl bg-plate py-1 pl-4 pr-1 text-sm shadow-[0_2px_14px_rgb(0_0_0/0.22)]"
    >
      <p
        className={cn(
          "min-w-0 flex-1 break-words py-2 font-medium leading-snug",
          notice.tone === "error" ? "text-rust" : "text-leaf"
        )}
      >
        {notice.text}
      </p>
      {action &&
        ("href" in action ? (
          <Link href={action.href} className={link}>
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onPress} className={link}>
            {action.label}
          </button>
        ))}
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="app-bar-action shrink-0">
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}
