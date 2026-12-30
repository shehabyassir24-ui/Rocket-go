import { siteUrl } from "@/lib/site-url";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { SiteShell } from "@/components/layout/site-shell";
import { loadBusinessTypes, loadOffers, loadShops } from "@/features/public/data";
import { HomeView } from "@/features/public/home-view";
import { db } from "@/lib/db";
import { rankedAds } from "@/features/local/ad-pricing";
import { activeAds } from "@/features/local/data";
import { getCurrentSession } from "@/server/auth/session";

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
  const [types, shops, offers, session] = await Promise.all([loadBusinessTypes(), loadShops(), loadOffers(), getCurrentSession()]);
  const [ads, promoted] = await Promise.all([
    db.localAd.findMany({ where: activeAds(), orderBy: [{ start: "desc" }, { id: "asc" }] }),
    db.artisan.findMany({ where: { active: true, plan: 3, until: { gt: new Date() } }, select: { name: true, id: true, trade: true } }),
  ]);
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const base = siteUrl(process.env.APP_URL ?? "");
  return (
    <SiteShell>
      {base ? (
        <script type="application/ld+json" nonce={nonce}>
          {JSON.stringify(siteJsonLd(base)).replace(/</g, "\\u003c")}
        </script>
      ) : null}

      <HomeView
        ads={rankedAds(ads)}
        promoted={promoted}
        types={types}
        shops={shops}
        offers={offers.status === "ready" ? offers.data : []}
        signedIn={Boolean(session)}
      />
    </SiteShell>
  );
}
