import { siteUrl } from "@/lib/site-url";
import type { Metadata } from "next";
import { Suspense } from "react";
import { SkeletonCards, SkeletonRegion } from "@/components/ui/skeleton";
import { headers } from "next/headers";
import { SiteShell } from "@/components/layout/site-shell";
import { IntroSplash } from "@/features/intro/intro-splash";
import { loadBusinessTypes, loadHomeOffers, loadShops } from "@/features/public/data";
import { HomeView, HomeListings } from "@/features/public/home-view";
import { db } from "@/lib/db";
import { rankedAds } from "@/features/local/ad-pricing";
import { activeAds } from "@/features/local/data";

const DESCRIPTION = "تسوّق من المحلات واطلب صنايعي وشوف إعلانات تفتيش كفر سعد والعزب المجاورة.";

// What search engines show for the home page: a clear title and description (not the page's running text).
export const metadata: Metadata = {
  title: { absolute: "Rocket | كل اللي تحتاجه.. نوصّلهولك" },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: "Rocket | كل اللي تحتاجه.. نوصّلهولك", description: DESCRIPTION, url: "/" },
};

/** Structured data: tells Google the site's name ("Rocket") and its logo, used in search results. */
function siteJsonLd(base: string) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Rocket",
      alternateName: ["Rocket Go", "روكيت"],
      url: `${base}/`,
      inLanguage: "ar-EG",
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Rocket",
      url: `${base}/`,
      logo: `${base}/icons/icon-512.png`,
      slogan: "Deliver Everything",
    },
  ];
}

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const base = siteUrl(process.env.APP_URL ?? "");
  return (
    <SiteShell>
      {base ? (
        <script type="application/ld+json" nonce={nonce}>
          {JSON.stringify(siteJsonLd(base)).replace(/</g, "\\u003c")}
        </script>
      ) : null}

      <IntroSplash />
      <HomeView>
        <Suspense fallback={<SkeletonRegion className="space-y-4"><div className="h-6 w-36 rounded bg-canvas" /><SkeletonCards count={3} /></SkeletonRegion>}>
          <Listings />
        </Suspense>
      </HomeView>
    </SiteShell>
  );
}

/** The shell, headline and actions stream before the catalog needs a DB connection.
 * Start independent reads together; nothing is cached across users or time boundaries. */
async function Listings() {
  const [types, shops, offers, ads, promoted] = await Promise.all([
    loadBusinessTypes(), loadShops({}, 6), loadHomeOffers().catch(() => []),
    db.localAd.findMany({ where: activeAds(), orderBy: [{ start: "desc" }, { id: "asc" }], select: { id:true, title:true, detail:true, phone:true, image:true, end:true, priority:true } }),
    db.artisan.findMany({ where: { active: true, plan: 3, until: { gt: new Date() } }, select: { name: true, id: true, trade: true } }),
  ]);
  return <HomeListings ads={rankedAds(ads)} promoted={promoted} types={types} shops={shops} offers={offers} />;
}
