import { Suspense } from "react";
import { SkeletonCards, SkeletonRegion } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { Icon } from "@/components/ui/icon";
import { categoryStyle } from "@/features/public/category-style";
import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { loadBusinessTypes, loadShops } from "@/features/public/data";
import { ShopCard } from "@/features/public/shop-card";

export const metadata: Metadata = { title: "استكشف الأنشطة", description: "كل مطاعم ومحلات وصيدليات منطقتك في مكان واحد: اختار النشاط واطلب منه على Rocket." };

export default async function ExplorePage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  return (
    <SiteShell>
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader title="استكشف الأنشطة" description="كل الأنشطة المعتمدة في Rocket. اختر تصنيفاً أو ابحث بالاسم من الأعلى." />
        <Suspense fallback={<SkeletonRegion><SkeletonCards count={6} /></SkeletonRegion>}>
          <ExploreResults type={type} />
        </Suspense>
      </div>
    </SiteShell>
  );
}

async function ExploreResults({ type }: { type?: string }) {
  // On the unfiltered page, types and shops are independent reads.
  const [types, unfiltered] = await Promise.all([loadBusinessTypes(), type ? Promise.resolve(null) : loadShops()]);
  const activeType = types.find((t) => t.code === type)?.code;
  const shops = unfiltered ?? await loadShops(activeType ? { businessType: activeType } : {});
  const labels = new Map(types.map((t) => [t.code, t.nameAr]));
  return <>
        {!activeType && types.length > 0 ? (
          <nav aria-label="الأقسام">
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {types.map((t) => (
                <li key={t.code}>
                  <Link href={`/explore?type=${encodeURIComponent(t.code)}`} className="group flex h-20 items-center gap-3 rounded-card border border-line bg-surface p-3 text-base font-bold transition-all hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-card">
                    <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl transition-transform group-hover:scale-110 ${categoryStyle(t.code).tint}`}><Icon name={categoryStyle(t.code).icon} className="size-6" /></span>
                    {t.nameAr}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <TabLinks
          label="تصفية حسب نوع النشاط"
          items={[
            { href: "/explore", label: "الكل", active: !activeType },
            ...types.map((t) => ({ href: `/explore?type=${encodeURIComponent(t.code)}`, label: t.nameAr, active: activeType === t.code })),
          ]}
        />
        {shops.length === 0 ? (
          <EmptyState icon="store" title="لا توجد أنشطة في هذا التصنيف حالياً">جرّب تصنيفاً آخر أو عد لاحقاً.</EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shops.map((s) => (
              <li key={s.id}>
                <ShopCard shop={s} typeLabel={activeType === "phone_repair" ? "صيانة الموبايلات" : labels.get(s.businessType)} repair={activeType === "phone_repair"} />
              </li>
            ))}
          </ul>
        )}
  </>;
}
