import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_APP_URL || "https://glycocart.deepansadhukhan.com";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/sample"].map((path) => ({ url: new URL(path, SITE).href }));
}
