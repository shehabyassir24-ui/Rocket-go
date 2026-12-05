import Link from "next/link";
import { BoxArt, PhoneArt, PinArt, ScooterArt, ShieldArt, SkylineArt, StopwatchArt, Swoosh } from "@/components/brand/art";
import { Icon, type IconName } from "@/components/ui/icon";
import { SectionTitle } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatDateTime } from "@/lib/format";
import type { PublicOfferView } from "./data";
import { LandingSections, Ticker } from "./landing-sections";
import { categoryStyle } from "./category-style";
import { ShopCard } from "./shop-card";
import type { BusinessTypeOption, ShopSummary } from "./types";

const HERO_POINTS: { icon: IconName; label: string }[] = [
  { icon: "cart", label: "تسوّق أونلاين" },
  { icon: "store", label: "من محلات منطقتك" },
  { icon: "truck", label: "توصيل لباب البيت" },
];

const PROMOS = [
  { title: "توصيل أسرع..", accent: "لحياة أسهل", Art: BoxArt, dark: true },
  { title: "متابعة طلبك", accent: "لحظة بلحظة", Art: PinArt, dark: false },
  { title: "في أسرع", accent: "وقت", Art: StopwatchArt, dark: true },
  { title: "أمان في", accent: "كل طلباتك", Art: ShieldArt, dark: false },
] as const;

/** Home page body: hero, promo tiles, categories, running offers, available shops, then the landing sections. Pure: the page loads the data. */
export function HomeView({ types, shops, offers }: { types: BusinessTypeOption[]; shops: ShopSummary[]; offers: PublicOfferView[]; signedIn?: boolean }) {
  const typeLabel = new Map(types.map((t) => [t.code, t.nameAr]));
  const perType = new Map<string, number>();
  for (const s of shops) perType.set(s.businessType, (perType.get(s.businessType) ?? 0) + 1);
  const featured = shops.slice(0, 6);
  const topOffers = offers.slice(0, 4);
  return (
    <>
      <section className="rocket-hero relative overflow-hidden bg-navy-900 text-white">
        <SkylineArt className="pointer-events-none absolute inset-x-0 bottom-0 h-40 w-full" />
        <svg aria-hidden="true" viewBox="0 0 1440 90" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full sm:h-20">
          <path d="M0 90V70C380 18 900 6 1440 40v8C900 20 420 40 0 90z" fill="#FF7A1A" />
          <path d="M0 90C420 46 900 30 1440 58v32z" className="fill-background" />
        </svg>
        <div className="relative mx-auto grid w-full max-w-page items-center gap-6 px-4 pb-20 pt-8 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-24 lg:pt-14">
          <div className="flex min-w-0 animate-rise-in flex-col gap-6">
            <span className="flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-silver">
              <span className="size-1.5 rounded-full bg-accent" />
              مطاعم ومحلات منطقتك في سلة واحدة
            </span>
            <h1 className="text-4xl font-bold leading-[1.25] tracking-tight sm:text-5xl lg:text-6xl">
              <span className="hero-word" style={{ animationDelay: "80ms" }}>كل</span>{" "}
              <span className="hero-word" style={{ animationDelay: "180ms" }}>اللي</span>{" "}
              <span className="hero-word" style={{ animationDelay: "280ms" }}>تحتاجه..</span>
              <span className="relative mt-1 block w-fit text-accent">
                <span className="hero-word" style={{ animationDelay: "430ms" }}>نوصّلهولك!</span>
                <Swoosh className="draw-in absolute -bottom-5 inset-x-0" />
              </span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-silver sm:text-lg">اطلب من أكثر من نشاط في طلب واحد، تابع كل خطوة لحظة بلحظة، وسائق يوصّل لحد باب بيتك.</p>
            <form action="/search" role="search" className="flex max-w-xl items-center gap-2 rounded-full bg-surface p-1.5 shadow-pop">
              <label htmlFor="hero-q" className="sr-only">ابحث عن نشاط</label>
              <Icon name="search" className="ms-3 size-5 text-ink-faint" />
              <input id="hero-q" name="q" type="search" maxLength={60} placeholder="ابحث عن مطعم أو صيدلية أو سوبر ماركت" className="h-11 min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-faint focus:outline-none" />
              <button type="submit" className="btn-shine h-11 shrink-0 rounded-full bg-accent px-4 text-sm font-bold text-navy-950 hover:bg-accent-hover sm:px-7">اطلب دلوقتي</button>
            </form>
            <ul className="flex max-w-xl divide-x divide-white/15 divide-x-reverse">
              {HERO_POINTS.map((p) => (
                <li key={p.label} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 px-2 text-center text-xs font-semibold text-silver sm:flex-row sm:text-sm">
                  <Icon name={p.icon} className="size-5 text-accent" />
                  {p.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative hidden lg:block">
            <span aria-hidden="true" className="absolute inset-x-10 inset-y-6 rounded-full bg-navy-600/50 blur-3xl" />
            <span aria-hidden="true" className="glow-pulse absolute bottom-10 end-10 size-48 rounded-full bg-accent/20 blur-3xl" />
            <div className="relative animate-[ride-in_1.1s_cubic-bezier(0.2,0.8,0.2,1)_both]">
              <ScooterArt moving className="w-full animate-float drop-shadow-2xl" />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto mt-6 w-full max-w-page px-4 sm:px-6"><Ticker /></div>

      <div className="mx-auto flex w-full max-w-page flex-col gap-14 px-4 py-10 sm:px-6">
        <ul className="rail -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 lg:grid-cols-4" aria-label="ليه Rocket">
          {PROMOS.map(({ title, accent, Art, dark }) => (
            <li key={title} className={`group relative flex min-h-36 w-72 shrink-0 snap-start items-center gap-2 overflow-hidden rounded-card p-5 sm:w-auto ${dark ? "bg-navy-900 text-white" : "border border-line bg-surface"}`}>
              <p className="relative z-10 flex min-w-0 flex-col text-base font-bold leading-snug sm:text-lg">
                {title}
                <span className="text-accent">{accent}</span>
                <Swoosh className="mt-1 h-2 w-16" />
              </p>
              <Art className="float-on-hover ms-auto h-24 w-auto max-w-[45%] shrink-0" />
            </li>
          ))}
        </ul>

<div className="grid gap-3 md:grid-cols-2">
        <Link href="/budget" className="group flex items-center gap-4 rounded-card border border-accent/40 bg-accent/10 p-4 transition hover:-translate-y-0.5 hover:shadow-card">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-navy-950"><Icon name="wallet" className="size-6" /></span>
          <span className="flex flex-col">
            <span className="text-base font-bold">اطلب بميزانيتك</span>
            <span className="text-sm text-muted">قولنا معاك كام وكام فرد، ونجهزلك أحسن طلب شامل التوصيل.</span>
          </span>
          <Icon name="chevronLeft" className="ms-auto size-5 transition-transform group-hover:-translate-x-1" />
        </Link>
        <Link href="/account/wanted/new" className="group flex items-center gap-4 rounded-card border border-navy-900/20 bg-navy-950 p-4 text-white transition hover:-translate-y-0.5 hover:shadow-card">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-accent"><Icon name="search" className="size-6" /></span>
          <span className="flex flex-col">
            <span className="text-base font-bold">مش لاقي حاجة؟ اطلبها</span>
            <span className="text-sm text-silver">قطعة غيار أو أي حاجة نادرة: صوّرها والمحلات تبعتلك عروض.</span>
          </span>
          <Icon name="chevronLeft" className="ms-auto size-5 transition-transform group-hover:-translate-x-1" />
        </Link>
        </div>

        {types.length > 0 ? (
          <section className="flex flex-col gap-5" aria-labelledby="types-title">
            <SectionTitle action={<Link href="/explore" className="text-sm font-bold text-accent-deep hover:underline">كل الأنشطة</Link>}><span id="types-title">ماذا تريد أن تطلب؟</span></SectionTitle>
            <ul className="rail -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0 lg:grid-cols-8">
              {types.map((t, i) => {
                const style = categoryStyle(t.code);
                const n = perType.get(t.code);
                return (
                  <li key={t.code} style={{ animationDelay: `${i * 40}ms` }} className="w-24 shrink-0 animate-rise-in sm:w-auto">
                    <Link href={`/explore?type=${encodeURIComponent(t.code)}`} className="group flex h-full flex-col items-center gap-2 rounded-card border border-line bg-surface px-2 py-4 text-center transition-all hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-card">
                      <span className={`flex size-12 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-110 ${style.tint}`}><Icon name={style.icon} className="size-6" /></span>
                      <span className="text-sm font-bold leading-tight">{t.nameAr}</span>
                      <span className={`text-[11px] font-semibold ${n ? "text-success-ink" : "text-ink-faint"}`}>{n ? `${n} نشاط` : "قريباً"}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {topOffers.length > 0 ? (
          <section className="flex flex-col gap-5" aria-labelledby="offers-title">
            <SectionTitle action={<Link href="/offers" className="text-sm font-bold text-accent-deep hover:underline">كل العروض</Link>}><span id="offers-title">عروض جارية</span></SectionTitle>
            <ul className="rail -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
              {topOffers.map((o) => (
                <li key={o.id} className="w-64 shrink-0 sm:w-auto">
                  <Link href={`/shops/${o.shop.id}`} className="relative flex h-full flex-col gap-2 overflow-hidden rounded-card bg-navy-900 p-5 text-white shadow-card transition-all hover:-translate-y-0.5 hover:shadow-pop">
                    <span aria-hidden="true" className="absolute -end-8 -top-8 size-24 rounded-full bg-accent/25" />
                    <span className="relative w-fit rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-navy-950">{o.discountLabel ?? "عرض"}</span>
                    <span className="relative text-lg font-bold">{o.title}</span>
                    <span className="relative text-sm text-silver">{o.shop.name}</span>
                    <span className="relative mt-auto flex items-center gap-1.5 pt-2 text-xs text-silver-dim"><Icon name="clock" className="size-3.5" />ينتهي {formatDateTime(o.endsAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="flex flex-col gap-5" aria-labelledby="shops-title">
          <SectionTitle action={<Link href="/explore" className="text-sm font-bold text-accent-deep hover:underline">عرض الكل</Link>}>
            <span id="shops-title">أنشطة متاحة</span>
          </SectionTitle>
          {featured.length === 0 ? (
            <EmptyState icon="store" title="لا توجد أنشطة معتمدة بعد">ستظهر الأنشطة هنا فور اعتمادها من الإدارة.</EmptyState>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((s) => (
                <li key={s.id}><ShopCard shop={s} typeLabel={typeLabel.get(s.businessType)} /></li>
              ))}
            </ul>
          )}
        </section>

        <section className="relative grid items-center gap-6 overflow-hidden rounded-sheet border border-line bg-surface p-6 sm:p-10 md:grid-cols-[1fr_auto]" aria-labelledby="app-title">
          <div className="flex flex-col gap-3">
            <h2 id="app-title" className="text-3xl font-bold tracking-tight sm:text-4xl">اطلب <span className="text-accent">دلوقتي!</span></h2>
            <p className="max-w-lg text-ink-muted">Rocket يشتغل كتطبيق على موبايلك: افتح الموقع من المتصفح واختر «إضافة إلى الشاشة الرئيسية»، وهتلاقيه جنب تطبيقاتك.</p>
            <Link href="/explore" className="mt-2 inline-flex w-fit items-center gap-2 rounded-full bg-navy-900 px-6 py-3 text-sm font-bold text-white hover:bg-navy-800">ابدأ التسوق<Icon name="arrowLeft" className="size-4" /></Link>
          </div>
          <PhoneArt className="mx-auto h-56 w-auto animate-float" />
        </section>

        <LandingSections />
      </div>
    </>
  );
}
