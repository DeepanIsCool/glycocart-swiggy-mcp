"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * The OAuth routes send failures back to the landing page as
 * `?connect_error=<reason>`. Read in the browser, so the page itself can be a
 * static file.
 */
const REASONS: Record<string, string> = {
  no_code:
    "Swiggy didn't send back a sign-in code, which usually means its screen was closed before approving. Try again.",
  not_authorized: "Swiggy didn't grant access. Try again and approve the request on Swiggy's screen.",
  login_failed: "Couldn't start sign-in with Swiggy. Try again in a minute.",
  no_redirect: "Couldn't start sign-in with Swiggy. Try again in a minute.",
  oauth_failed: "Swiggy sign-in didn't complete. Try again in a minute.",
  session_unavailable: "Signed in, but GlycoCart couldn't open a session with Swiggy. Try again in a minute."
};

export function ConnectError() {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("connect_error");
    if (reason) setText(REASONS[reason] ?? "Sign-in with Swiggy didn't complete. Try again in a minute.");
  }, []);

  if (!text) return null;
  return (
    <p role="alert" className="mb-5 rounded-xl bg-rust-pale px-4 py-3 text-base text-ink">
      {text} Or{" "}
      <Link href="/sample?ask=lunch" className="font-semibold underline underline-offset-4">
        watch a sample run
      </Link>
      , which needs no account.
    </p>
  );
}
