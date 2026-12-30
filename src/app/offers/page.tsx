import { Suspense } from "react";
import { SkeletonCards, SkeletonRegion } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { SiteShell } from "@/components/layout/site-shell";
import { PageHeader } from "@/components/ui/page-header";
import { OffersList } from "@/features/public/offers-list";
import { ResultState } from "@/features/shared/result-state";
import { loadOffers } from "@/features/public/data";

export const metadata: Metadata = { title: "العروض النشطة", description: "أحدث عروض وخصومات المحلات والمطاعم في منطقتك على Rocket." };

export default async function OffersPage() {
  return (
    <SiteShell>
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader title="العروض النشطة" description="عروض الأنشطة السارية حالياً. تختفي العروض المنتهية تلقائياً." />
        <Suspense fallback={<SkeletonRegion><SkeletonCards count={3} /></SkeletonRegion>}><OfferResults /></Suspense>
      </div>
    </SiteShell>
  );
}

async function OfferResults() {
  const result = await loadOffers();
  return result.status === "ready" ? <OffersList offers={result.data} /> : <ResultState result={result} />;
}
