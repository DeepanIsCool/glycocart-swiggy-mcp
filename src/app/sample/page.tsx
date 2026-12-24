import type { Metadata, Viewport } from "next";
import { SampleShell } from "@/components/sample-shell";

export const metadata: Metadata = {
  title: "Sample run",
  description:
    "Watch GlycoCart search a made-up menu, rank it for a made-up person and fill a cart. The ranking and the cart rules are the app's own code; a script stands in for the AI model.",
  alternates: { canonical: "/sample" }
};

/** The keyboard shrinks the page instead of covering the search box. See chat/page.tsx. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function SamplePage() {
  return (
    <>
      <noscript>
        <p className="bg-rust-pale p-4 text-base">The sample runs in your browser, so it needs JavaScript.</p>
      </noscript>
      <SampleShell />
    </>
  );
}
