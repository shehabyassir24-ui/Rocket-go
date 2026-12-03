import type { MetadataRoute } from "next";

/** Public storefront pages are indexable; account areas and the API are not. */
export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL;
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/merchant", "/driver", "/account", "/checkout", "/cart"] }],
    sitemap: base ? `${base.replace(/\/$/, "")}/sitemap.xml` : undefined,
  };
}
