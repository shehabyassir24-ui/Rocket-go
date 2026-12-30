import { siteUrl } from "@/lib/site-url";
import type { MetadataRoute } from "next";
import { listPublicMerchants } from "@/server/catalog/public";

export const revalidate = 3600;

/** Home, browse pages and every approved shop, so search engines find (and refresh) them. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl(process.env.APP_URL ?? "http://localhost:3000");
  const fixed = ["", "/explore", "/offers", "/for-merchants", "/courier", "/ads", "/services", "/privacy"].map((path) => ({ url: `${base}${path}`, changeFrequency: "daily" as const, priority: path === "" ? 1 : 0.7 }));
  const shops = await listPublicMerchants({}).catch(() => []);
  return [...fixed, ...shops.map((s) => ({ url: `${base}/shops/${s.id}`, changeFrequency: "daily" as const, priority: 0.6 }))];
}
