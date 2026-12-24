import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_APP_URL || "https://glycocart.deepansadhukhan.com";

/** Everything but the two public pages is behind a Swiggy sign-in. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dev/"] },
    sitemap: new URL("/sitemap.xml", SITE).href
  };
}
