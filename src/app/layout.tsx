import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import "./globals.css";

/**
 * One family for everything, with a width axis: narrow and heavy for headings
 * and rank numbers, normal for text. Next downloads it once at build time and
 * serves it from this site, so a visitor's browser never asks Google for it.
 * The rupee sign is in the latin-ext subset.
 */
const anek = Anek_Latin({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-anek",
  display: "swap"
});

/**
 * Declaring both schemes stops a browser's force-dark filter from inventing its
 * own dark theme over the light one.
 */
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#E8EDEA" },
    { media: "(prefers-color-scheme: dark)", color: "#1A211D" }
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
};

const description =
  "An agent that searches Swiggy, ranks the dishes to suit your health details and fills the cart. It cannot order or pay. Try it on a sample menu without signing in.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://glycocart.deepansadhukhan.com"),
  title: { default: "GlycoCart", template: "%s | GlycoCart" },
  description,
  openGraph: {
    title: "GlycoCart: a Swiggy cart to suit your health details",
    description,
    type: "website",
    siteName: "GlycoCart"
  },
  twitter: { card: "summary_large_image" }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={anek.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
