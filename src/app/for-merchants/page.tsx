import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { Icon, type IconName } from "@/components/ui/icon";
import { SavingsCalculator } from "@/features/growth/savings-calculator";
import { formatNumber } from "@/lib/format";
import { getSetting } from "@/lib/settings";
import { TRIAL_DAYS } from "@/lib/memberships/rules";
import { listMembershipPlans } from "@/server/memberships/service";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "لأصحاب المحلات — بيع أونلاين من غير عمولة",
  description: "افتح محلك على Rocket: أول شهر مجاني، بعده اشتراك شهري ثابت ورسوم بسيطة على كل طلب، من غير أي عمولة على مبيعاتك. فلوس الطلب بتوصلك على طول.",
  alternates: { canonical: "/for-merchants" },
  openGraph: { title: "بيع أونلاين من غير عمولة | Rocket", description: "أول شهر مجاني، واشتراك ثابت بدل نسبة من كل طلب.", url: "/for-merchants" },
};

const BENEFITS: { icon: IconName; title: string; text: string }[] = [
  { icon: "percent", title: "صفر عمولة", text: "مبناخدش نسبة من مبيعاتك. اشتراك ثابت ورسوم بسيطة على الطلب، وكل ما تبيع أكتر تكسب أكتر." },
  { icon: "wallet", title: "فلوسك ليك على طول", text: "العميل بيحوّل على فودافون كاش أو إنستا باي بتاعك انت، من غير ما تستنى تسوية." },
  { icon: "truck", title: "توصيل بسائقينك أو سائقين المنطقة", text: "ضيف سائقينك، أو سيب الطلب يتوزع على سائقين قريبين، وتابعه على الخريطة لحظة بلحظة." },
  { icon: "chart", title: "لوحة كاملة لمحلك", text: "طلبات، منتجات، عروض، تقييمات، تقارير، وشات مع العميل على كل طلب، من موبايلك." },
  { icon: "users", title: "عملاء من منطقتك", text: "العملاء بيكسبوا نقاط ويجيبوا صحابهم، ومحلك بيظهر لكل اللي بيدوّر في منطقتك." },
  { icon: "zap", title: "تبدأ في يوم", text: "سجّل، ضيف بيانات محلك ومنتجاتك، وبعد المراجعة تستقبل أول طلب." },
];

const STEPS = ["سجّل حسابك كتاجر وفعّله من إيميلك", "ضيف اسم المحل وعنوانه ومواعيده وأرقام التحويل بتاعتك", "ضيف منتجاتك بالصور والأسعار", "بعد مراجعة فريقنا، محلك يظهر وتبدأ تستقبل طلبات"];

const FAQ: { q: string; a: string }[] = [
  { q: "فيه عمولة على المبيعات؟", a: "لأ خالص. بتدفع اشتراك شهري ثابت، ورسوم بسيطة على كل طلب بتوافق عليه، والرسوم بترجع لو الطلب اتلغى." },
  { q: "الفلوس بتوصلني إزاي؟", a: "العميل بيحوّل ثمن الطلب على رقم فودافون كاش أو إنستا باي بتاعك انت، وبيرفع الإيصال، وانت بتأكد الاستلام." },
  { q: "لازم يكون عندي سائقين؟", a: "لأ. تقدر تضيف سائقينك، أو تسيب الطلب يتعرض على سائقين المنطقة المسجلين على Rocket." },
  { q: "أقدر أوقف الطلبات وقت الزحمة؟", a: "أيوه، فيه زرار «مشغول» يوقّف استقبال الطلبات لمدة تحددها، ومواعيد عمل بتتحكم فيها." },
  { q: "لو مش عاجبني أكمّل؟", a: "مفيش عقود. الاشتراك شهري، ولو مجدّدتش محلك بيختفي من الموقع لحد ما ترجع." },
];

export default async function ForMerchantsPage() {
  const [plans, fee] = await Promise.all([listMembershipPlans().catch(() => []), getSetting("orders.merchant_fee_per_order")]);
  const monthly = plans.filter((p) => p.durationDays <= 31);
  const yearly = plans.filter((p) => p.durationDays > 31);
  const basic = monthly.find((p) => p.tier === "REGULAR")?.priceCents ?? 9900;
  const premium = monthly.find((p) => p.tier === "BUSINESS")?.priceCents ?? 19800;
  const cta = "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 font-bold";

  return (
    <SiteShell>
      <section className="rocket-hero dot-grid-light relative overflow-hidden bg-navy-950 text-white">
        <div className="relative mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-14 sm:px-6 sm:py-20">
          <span className="w-fit rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-accent">لأصحاب المحلات والمطاعم</span>
          <h1 className="max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            بيع أونلاين لكل منطقتك، <span className="text-accent">من غير ما تدفع عمولة</span>
          </h1>
          <p className="max-w-2xl text-lg leading-8 text-silver">
            أول <span className="num">{formatNumber(TRIAL_DAYS)}</span> يوم مجاناً من اعتماد محلك: بدون اشتراك أو عمولة أو رسوم طلبات أو شحن رصيد. بعدها اشتراك ثابت ورسوم <span className="num">{formatNumber(fee)}</span> جنيه بس على الطلب، والفلوس بتوصلك انت على طول.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/register?role=merchant" className={`${cta} bg-accent text-navy-950 hover:brightness-95`}>
              <Icon name="store" className="size-5" />سجّل محلك مجاناً
            </Link>
            <a href="#calculator" className={`${cta} border border-white/20 hover:bg-white/10`}>
              <Icon name="dollar" className="size-5" />احسب هتوفّر قد إيه
            </a>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-silver">
            {["أول شهر مجاني", "من غير عقود", "إلغاء في أي وقت"].map((t) => (
              <li key={t} className="flex items-center gap-1.5"><Icon name="checkCircle" className="size-4 text-success" />{t}</li>
            ))}
          </ul>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-page flex-col gap-16 px-4 py-14 sm:px-6">
        <section aria-labelledby="benefits-title" className="flex flex-col gap-6">
          <h2 id="benefits-title" className="text-2xl font-bold sm:text-3xl">ليه أصحاب المحلات بيختاروا Rocket</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map((b) => (
              <li key={b.title} className="flex flex-col gap-2 rounded-card border border-line bg-surface p-5">
                <span className="flex size-11 items-center justify-center rounded-control bg-brand-soft text-ink"><Icon name={b.icon} className="size-5" /></span>
                <h3 className="text-lg font-bold">{b.title}</h3>
                <p className="text-sm leading-7 text-ink-muted">{b.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="calculator" aria-labelledby="calc-title" className="flex scroll-mt-24 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 id="calc-title" className="text-2xl font-bold sm:text-3xl">احسب الفرق بنفسك</h2>
            <p className="text-ink-muted">حرّك الأرقام على حسب محلك، وشوف هتدفع قد إيه على Rocket مقارنة بمنصة بتاخد عمولة.</p>
          </div>
          <SavingsCalculator feeEgp={fee} basicMonthlyEgp={basic / 100} premiumMonthlyEgp={premium / 100} />
        </section>

        <section aria-labelledby="plans-title" className="flex flex-col gap-6">
          <h2 id="plans-title" className="text-2xl font-bold sm:text-3xl">الباقات</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {[
              { tier: "REGULAR", name: "الأساسية", perks: ["محلك ظاهر لكل عملاء المنطقة", "طلبات وشات وتقييمات وتقارير", "عروض شهرية مجانية"] },
              { tier: "BUSINESS", name: "المميزة", perks: ["كل مميزات الأساسية", "محلك بيظهر في أول القائمة بعلامة «مميز»", "عروض شهرية أكتر"] },
            ].map((t) => {
              const m = monthly.find((p) => p.tier === t.tier);
              const y = yearly.find((p) => p.tier === t.tier);
              const featured = t.tier === "BUSINESS";
              return (
                <div key={t.tier} className={featured ? "flex flex-col gap-4 rounded-sheet border-2 border-accent bg-navy-950 p-6 text-white" : "flex flex-col gap-4 rounded-sheet border border-line bg-surface p-6"}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xl font-bold">{t.name}</h3>
                    {featured ? <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-navy-950">الأكتر طلباً</span> : null}
                  </div>
                  <p className="flex items-end gap-1"><span className="num text-4xl font-extrabold">{formatNumber((m?.priceCents ?? (featured ? premium : basic)) / 100)}</span><span className="pb-1 text-sm opacity-75">جنيه / شهر</span></p>
                  {y ? <p className="text-sm opacity-80">أو <span className="num font-bold">{formatNumber(y.priceCents / 100)}</span> جنيه في السنة (شهرين هدية)</p> : null}
                  <ul className="flex flex-col gap-2 text-sm">
                    {t.perks.map((p) => <li key={p} className="flex items-start gap-2"><Icon name="check" className="mt-0.5 size-4 shrink-0 text-success" />{p}</li>)}
                    <li className="flex items-start gap-2"><Icon name="check" className="mt-0.5 size-4 shrink-0 text-success" />رسوم <span className="num">{formatNumber(fee)}</span> جنيه على الطلب، من غير عمولة</li>
                  </ul>
                  <Link href="/register?role=merchant" className={`${cta} mt-auto ${featured ? "bg-accent text-navy-950" : "bg-navy-900 text-white"}`}>ابدأ أول شهر مجاناً</Link>
                </div>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="steps-title" className="grid gap-8 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <h2 id="steps-title" className="text-2xl font-bold sm:text-3xl">تبدأ إزاي؟</h2>
            <ol className="flex flex-col gap-3">
              {STEPS.map((s, i) => (
                <li key={s} className="flex items-start gap-3 rounded-card border border-line bg-surface p-4">
                  <span className="num flex size-8 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-navy-950">{formatNumber(i + 1)}</span>
                  <span className="pt-1">{s}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-col gap-4">
            <h2 className="text-2xl font-bold sm:text-3xl">أسئلة أصحاب المحلات</h2>
            <div className="flex flex-col gap-2">
              {FAQ.map((f) => (
                <details key={f.q} className="group rounded-card border border-line bg-surface p-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-bold">
                    {f.q}<Icon name="chevronDown" className="size-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-2 text-sm leading-7 text-ink-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="rocket-hero dot-grid-light flex flex-col items-start gap-4 overflow-hidden rounded-sheet bg-navy-900 p-8 text-white sm:p-12">
          <h2 className="text-3xl font-extrabold">جاهز تستقبل أول طلب؟</h2>
          <p className="max-w-xl text-silver">سجّل دلوقتي، وأول شهر علينا. لو محتاج مساعدة في إضافة منتجاتك، فريقنا معاك.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/register?role=merchant" className={`${cta} bg-accent text-navy-950`}>سجّل محلك</Link>
            <Link href="/legal/support" className={`${cta} border border-white/20 hover:bg-white/10`}>كلّمنا</Link>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
