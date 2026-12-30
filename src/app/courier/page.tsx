import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { db } from "@/lib/db";
import { getCurrentSession } from "@/server/auth/session";
import { courierLabels } from "@/server/courier/service";
import { TripForm, ResponseForm } from "@/features/courier/forms";
import { formatEgp } from "@/lib/money";
import { PushPrompt } from "@/features/pwa/push-toggle";
import { Icon } from "@/components/ui/icon";

export const dynamic = "force-dynamic";
export const metadata = { title: "مشاوير روكيت", description: "اطلب توصيل طرد أو مشتريات من أي مكان داخل نطاق الخدمة. السعر بعد مراجعة المشوار." };

export default async function CourierPage() {
  const session = await getCurrentSession();
  const eligible = session?.user.role === "CUSTOMER" || session?.user.role === "MERCHANT";
  const trips = eligible ? await db.courierTrip.findMany({ where: { userId: session!.user.id }, orderBy: { createdAt: "desc" }, take: 100 }) : [];
  return <SiteShell><div className="mx-auto max-w-page space-y-5 p-4 sm:p-6">
    <header className="rounded-card border border-orange-500/40 bg-surface p-5">
      <div className="flex items-center gap-2 text-accent-deep"><Icon name="truck" className="size-6" /><span className="font-bold">مشاوير روكيت</span></div>
      <h1 className="mt-3 text-2xl font-bold sm:text-3xl">ابعت حاجة من مكان لمكان</h1>
      <p className="mt-2 text-sm text-ink-muted">للأفراد والمحلات. حدّد مكان الاستلام والتسليم في تفتيش كفر سعد والمناطق المحيطة، وبعد مراجعة التغطية هنقولك السعر.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">{["حدد العنوانين", "وافق على عرض السعر", "تابع حالة مشوارك"].map(t => <span key={t} className="rounded-control bg-surface-muted px-3 py-2 text-sm font-semibold"><Icon name="check" className="inline-block size-4 text-accent" /> {t}</span>)}</div>
    </header>
    {eligible && <PushPrompt text="تابع عروض الأسعار وحالة مشوارك من إشعارات الموبايل." />}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
        <h2 className="mb-4 text-lg font-bold">مشوار جديد</h2>
        {eligible ? <TripForm /> : session ? <p>الخدمة متاحة بحساب عميل أو تاجر.</p> : <Link href="/login?next=%2Fcourier" className="lc-btn">سجّل دخولك واطلب مشوار</Link>}
      </section>
      {eligible && <section className="space-y-3">
        <h2 className="text-lg font-bold">مشاويري</h2>
        {!trips.length && <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">معندكش مشاوير لسه.</p>}
        {trips.map(t => <article key={t.id} className="space-y-2 rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>مشوار #{t.number}</strong><span className="rounded-full bg-surface-muted px-3 py-1 text-sm">{courierLabels[t.status]}</span></div>
          <p className="break-words text-sm"><b>من</b> {t.pickup}</p><p className="break-words text-sm"><b>إلى</b> {t.dropoff}</p>
          <p className="break-words text-xs text-ink-muted">{t.detail}</p>
          {t.priceCents !== null && <p className="font-bold text-accent-deep">{formatEgp(t.priceCents)}</p>}
          {t.driverLabel && <p className="text-sm">المندوب: {t.driverLabel}</p>}
          <ResponseForm id={t.id} status={t.status} price={t.priceCents}/>
        </article>)}
      </section>}
    </div>
  </div></SiteShell>;
}
