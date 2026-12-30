import { directory, activeAds } from "@/features/local/data";
import { db } from "@/lib/db";
import Link from "next/link";
import type { Metadata } from "next";
import { SiteShell } from "@/components/layout/site-shell";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { loadBusinessTypes, loadShops } from "@/features/public/data";
import { ShopCard } from "@/features/public/shop-card";

export const metadata: Metadata = { title: "نتائج البحث" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const term = q.trim().slice(0, 60);
  const [types, shops] = await Promise.all([loadBusinessTypes(), term ? loadShops({ q: term }) : Promise.resolve([])]);
  const [workers, ads] = term
    ? await Promise.all([
        directory(term),
        db.localAd.findMany({
          where: { ...activeAds(), OR: [{ title: { contains: term, mode: "insensitive" } }, { detail: { contains: term } }] },
        }),
      ])
    : [[], []];
  const labels = new Map(types.map((t) => [t.code, t.nameAr]));

  return (
    <SiteShell>
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader
          title={term ? `نتائج البحث عن «${term}»` : "البحث"}
          description="ابحث عن محل أو صنايعي أو إعلان. للبحث عن منتج، افتح النشاط واستخدم بحث قائمته."
        />
        {workers.map((a) => (
          <Link className="lc-box" key={a.id} href={"/services?person=" + a.id}>
            {a.name} • {a.trade}
          </Link>
        ))}
        {ads.map((a) => (
          <Link className="lc-box" key={a.id} href={"/ads?show=" + a.id}>
            مموّل • {a.title}
          </Link>
        ))}
        {!term ? (
          <EmptyState icon="search" title="اكتب اسم نشاط للبحث">
            استخدم خانة البحث في أعلى الصفحة.
          </EmptyState>
        ) : shops.length === 0 ? (
          workers.length || ads.length ? null : (
            <EmptyState
              icon="search"
              title="لا نتائج مطابقة"
              action={
                <Link
                  href={`/account/wanted/new?q=${encodeURIComponent(q)}`}
                  className="rounded-full bg-accent px-5 py-2.5 font-bold text-navy-950"
                >
                  اطلبها من المحلات
                </Link>
              }
            >
              تأكد من الإملاء أو جرّب جزءاً أقصر من الاسم. ولو مش موجودة، اطلبها والمحلات اللي عندها تبعتلك عروض.
            </EmptyState>
          )
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shops.map((s) => (
              <li key={s.id}>
                <ShopCard shop={s} typeLabel={labels.get(s.businessType)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </SiteShell>
  );
}
