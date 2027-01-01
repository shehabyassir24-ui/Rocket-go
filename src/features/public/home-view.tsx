import Link from "next/link";
import type { ReactNode } from "react";
import { StaticScooter, StaticSkyline } from "@/components/brand/static-art";
import { Tile, type PublicAdTile } from "@/features/local/ui";
import { Carousel } from "@/features/local/client";
import { Icon } from "@/components/ui/icon";
import { SectionTitle } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatDateTime } from "@/lib/format";
import type { PublicOfferView } from "./data";

import { categoryStyle } from "./category-style";
import { ShopCard } from "./shop-card";
import type { BusinessTypeOption, ShopSummary } from "./types";

export function HomeView({ children }: { children: ReactNode }) {
  return (
    <>
      <section className="rocket-hero relative overflow-hidden bg-navy-900 text-white">
        <StaticSkyline priority className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-40" />
        <div className="relative mx-auto flex max-w-page items-center justify-between px-5 py-6 sm:px-8 sm:py-9">
          <div className="relative z-10">
            <p className="flex items-center gap-1 text-xs text-silver sm:text-base">
              <Icon name="pin" className="size-4 text-accent" />
              تفتيش كفر سعد والعزب المجاورة
            </p>
            <h1 className="mt-3 text-2xl font-bold leading-snug sm:text-5xl">
              كل منطقتك
              <br />
              <span className="text-accent">في مكان واحد</span>
            </h1>
          </div>
          <StaticScooter priority className="w-[38%] max-w-64 shrink-0" />
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-page flex-col gap-7 px-4 py-5 sm:px-6">
        <nav className="lc-home grid grid-cols-3 gap-2 sm:gap-4">
          {(
            [
              ["/explore", "store", "المحلات"],
              ["/services", "settings", "الصنايعية"],
              ["/ads", "tag", "الإعلانات"],
            ] as const
          ).map(([href, icon, label]) => (
            <Link
              key={href}
              href={href}
              className="rk-home-tile flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface py-4 text-sm font-bold text-ink shadow-card sm:text-lg"
            >
              <span className="rk-tile-icon grid size-11 place-items-center rounded-2xl bg-brand-soft text-accent-deep">
                <Icon name={icon} className="size-6" />
              </span>
              {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="طلبات سريعة" className="-mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
          <Link
            href="/account/wanted/new"
            className="rk-home-tile group col-span-2 flex min-h-20 items-center gap-3 rounded-2xl bg-accent px-4 py-3 text-navy-950 shadow-card transition hover:bg-accent-hover motion-safe:active:scale-[.98]"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy-950 text-accent">
              <Icon name="search" className="size-6" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-lg font-bold leading-snug">مش لاقي حاجة؟ اطلبها</span>
              <span className="text-sm leading-snug">اوصفها والمحلات تبعتلك عروض</span>
            </span>
            <Icon name="arrowLeft" className="size-5 motion-safe:transition-transform motion-safe:group-hover:-translate-x-1" />
          </Link>
          {([["/services?new=1", "clipboard", "اطلب خدمة"], ["/budget", "wallet", "حسب ميزانيتك"]] as const).map(([href, icon, label]) => (
            <Link
              key={href}
              href={href}
              className="rk-home-tile flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-accent/60 bg-brand-soft px-1.5 py-3 text-sm font-bold text-ink transition hover:border-accent motion-safe:active:scale-[.97] sm:text-base"
            >
              <Icon name={icon} className="size-5 text-accent-deep" />
              {label}
            </Link>
          ))}
        </nav>
        <Link href="/courier" className="rk-home-tile flex min-w-0 items-center gap-3 rounded-card border border-line bg-surface p-3 motion-safe:transition-colors hover:border-accent">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-control bg-brand-soft text-accent-deep"><Icon name="truck" className="size-6" /></span>
          <span className="min-w-0 flex-1"><b>مشاوير روكيت</b><span className="block text-xs text-ink-muted">توصيل طرد أو مشتريات من مكان لمكان</span></span>
          <Icon name="arrowLeft" className="size-5 shrink-0 text-accent-deep" />
        </Link>
        {children}
        <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
          <p className="flex items-center gap-2 font-bold"><Icon name="store" className="size-5 text-accent" /> كبّر نشاطك مع روكيت</p>
          <p className="mt-1 text-sm text-ink-muted">اعرض منتجاتك لأهل المنطقة أو روّج لنشاطك بإعلان مدفوع.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Link href="/for-merchants" className="rounded-control border border-line bg-surface-muted p-3 font-bold motion-safe:transition-colors hover:border-accent">افتح محلك على روكيت</Link>
            <Link href="/ads?new=1" className="rounded-control bg-orange-500 p-3 font-bold text-black motion-safe:transition-colors hover:bg-orange-400">احجز إعلان لنشاطك</Link>
          </div>
        </section>
      </div>
    </>
  );
}

export function HomeListings({
  types,
  shops,
  offers,
  ads = [],
  promoted = [],
}: {
  ads?: PublicAdTile[];
  promoted?: { id: string; name: string; trade: string }[];
  types: BusinessTypeOption[];
  shops: ShopSummary[];
  offers: PublicOfferView[];
}) {
  const typeLabel = new Map(types.map((t) => [t.code, t.nameAr]));
  const perType = new Map<string, number>();
  for (const s of shops) perType.set(s.businessType, (perType.get(s.businessType) ?? 0) + 1);
  const featured = shops.slice(0, 6);
  const topOffers = offers.slice(0, 4);
  return (<>
        {ads.length > 0 && (
          <Carousel>
            {ads.map((a) => (
              <Tile key={a.id} a={a} compact />
            ))}
          </Carousel>
        )}
        {promoted.length > 0 && (
          <section>
            <SectionTitle>صنايعية مميزون • مموّل</SectionTitle>
            <div className="lc-grid mt-3">
              {promoted.map((a) => (
                <Link key={a.id} prefetch={false} className="lc-box" href={"/services?person=" + a.id}>
                  {a.name} • {a.trade}
                </Link>
              ))}
            </div>
          </section>
        )}
        {types.length > 0 && shops.length > 0 ? (
          <section className="flex flex-col gap-5" aria-labelledby="types-title">
            <SectionTitle
              action={
                <Link href="/explore" className="text-sm font-bold text-accent-deep hover:underline">
                  كل الأنشطة
                </Link>
              }
            >
              <span id="types-title">ماذا تريد أن تطلب؟</span>
            </SectionTitle>
            <ul className="rail -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0 lg:grid-cols-8">
              {types
                .filter((t) => perType.has(t.code))
                .map((t) => {
                  const style = categoryStyle(t.code);
                  const n = perType.get(t.code);
                  return (
                    <li key={t.code} className="w-24 shrink-0 sm:w-auto">
                      <Link
                        prefetch={false} href={`/explore?type=${encodeURIComponent(t.code)}`}
                        className="group flex h-full flex-col items-center gap-2 rounded-card border border-line bg-surface px-2 py-4 text-center motion-safe:transition-transform hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-card"
                      >
                        <span
                          className={`flex size-12 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-110 ${style.tint}`}
                        >
                          <Icon name={style.icon} className="size-6" />
                        </span>
                        <span className="text-sm font-bold leading-tight">{t.nameAr}</span>
                        <span className={`text-[11px] font-semibold ${n ? "text-success-ink" : "text-ink-faint"}`}>
                          {n ? `${n} نشاط` : "قريباً"}
                        </span>
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </section>
        ) : null}

        {topOffers.length > 0 ? (
          <section className="flex flex-col gap-5" aria-labelledby="offers-title">
            <SectionTitle
              action={
                <Link href="/offers" className="text-sm font-bold text-accent-deep hover:underline">
                  كل العروض
                </Link>
              }
            >
              <span id="offers-title">عروض جارية</span>
            </SectionTitle>
            <ul className="rail -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
              {topOffers.map((o) => (
                <li key={o.id} className="w-64 shrink-0 sm:w-auto">
                  <Link
                    prefetch={false} href={`/shops/${o.shop.id}`}
                    className="relative flex h-full flex-col gap-2 overflow-hidden rounded-card bg-navy-900 p-5 text-white shadow-card motion-safe:transition-transform hover:-translate-y-0.5 hover:shadow-pop"
                  >
                    <span aria-hidden="true" className="absolute -end-8 -top-8 size-24 rounded-full bg-accent/25" />
                    <span className="relative w-fit rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-navy-950">
                      {o.discountLabel ?? "عرض"}
                    </span>
                    <span className="relative text-lg font-bold">{o.title}</span>
                    <span className="relative text-sm text-silver">{o.shop.name}</span>
                    <span className="relative mt-auto flex items-center gap-1.5 pt-2 text-xs text-silver-dim">
                      <Icon name="clock" className="size-3.5" />
                      ينتهي {formatDateTime(o.endsAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="flex flex-col gap-5" aria-labelledby="shops-title">
          <SectionTitle
            action={
              <Link href="/explore" className="text-sm font-bold text-accent-deep hover:underline">
                عرض الكل
              </Link>
            }
          >
            <span id="shops-title">أنشطة متاحة</span>
          </SectionTitle>
          {featured.length === 0 ? (
            <EmptyState icon="store" title="لا توجد أنشطة معتمدة بعد">
              ستظهر الأنشطة هنا فور اعتمادها من الإدارة.
            </EmptyState>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((s) => (
                <li key={s.id}>
                  <ShopCard shop={s} typeLabel={typeLabel.get(s.businessType)} />
                </li>
              ))}
            </ul>
          )}
        </section>

  </>);
}
