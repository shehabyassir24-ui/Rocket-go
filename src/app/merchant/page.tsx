import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon, type IconName } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { Notice } from "@/components/ui/states";
import { SectionTitle } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { countMerchantOrderTabs, loadMerchantOffers, loadMerchantPackages, loadMerchantToday } from "@/features/merchant/data";
import { ShopControls } from "@/features/merchant/shop-controls";
import { PushPrompt } from "@/features/pwa/push-toggle";
import { getOrderBalanceRequired, isPaused } from "@/server/merchants/availability";
import { formatEgp } from "@/lib/money";
import { SectionGate } from "@/features/shared/section-gate";
import { MERCHANT_STATUS } from "@/features/shared/status";
import { parseSocialLinks } from "@/lib/catalog/shop-contact";
import { formatNumber } from "@/lib/format";
import { requireRole } from "@/server/auth/guards";
import { db } from "@/lib/db";
import { getOwnMerchant } from "@/server/merchants/service";
import { loadMerchantHub } from "@/server/ops/hub";
import { resubmitMerchantAction } from "./actions";

export const metadata: Metadata = { title: "ملخص النشاط" };

const statusText = {
  PENDING_REVIEW: "نراجع بيانات نشاطك. يمكنك تعديلها حتى يتم الاعتماد.",
  APPROVED: "نشاطك معتمد ويظهر للعملاء.",
  REJECTED: "تم رفض الطلب. عدّل البيانات ثم أعد الإرسال.",
  SUSPENDED: "تم إيقاف نشاطك. تواصل مع الدعم.",
} as const;

export default async function MerchantOverviewPage() {
  const { user } = await requireRole("MERCHANT");
  const shop = await getOwnMerchant(user);
  const [counts, offers, packages, today, hub, productCounts, minimumBalance] = await Promise.all([
    countMerchantOrderTabs(user).catch(() => null),
    loadMerchantOffers(user),
    loadMerchantPackages(user),
    loadMerchantToday(user).catch(() => null),
    loadMerchantHub(user).catch(() => null),
    shop?.status === "APPROVED" ? db.product.groupBy({ by:["isAvailable"], where:{ merchantId:shop.id, archivedAt:null }, _count:{_all:true} }) : Promise.resolve([]),
    getOrderBalanceRequired(),
  ]);

  if (!shop) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">مرحباً {user.name}</h1>
        <Card className="flex flex-col items-start gap-3">
          <h2 className="text-lg font-bold">أكمل بيانات نشاطك</h2>
          <p className="text-sm text-ink-muted">أضف اسم النشاط ونوعه وساعات العمل، وسنراجعها قبل ظهوره للعملاء.</p>
          <LinkButton href="/merchant/profile">ابدأ الآن</LinkButton>
        </Card>
      </div>
    );
  }

  const info = MERCHANT_STATUS[shop.status];
  const available = productCounts.find(p=>p.isAvailable)?._count._all ?? 0;
  const productTotal = productCounts.reduce((n,p)=>n+p._count._all,0);
  // What makes a shop page convincing to customers; each item links to where it is set.
  const checklist = [
    { done: Boolean(shop.imageKey), label: "صورة أو لوجو للنشاط", href: "/merchant/profile" },
    { done: (shop.description ?? "").length >= 30, label: "وصف يعرّف العملاء بنشاطك", href: "/merchant/profile" },
    { done: Boolean(parseSocialLinks(shop.socialLinks).whatsapp || shop.phone), label: "رقم واتساب أو تليفون للتواصل", href: "/merchant/profile" },
    { done: shop.openingHours !== null, label: "ساعات العمل", href: "/merchant/profile" },
    ...(shop.status === "APPROVED" ? [{ done: available >= 3, label: "3 منتجات متاحة على الأقل", href: "/merchant/products/new" }] : []),
  ];
  const doneCount = checklist.filter((c) => c.done).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{shop.name}</h1>
          <p className="text-sm text-ink-muted">{statusText[shop.status]}</p>
        </div>
        <Badge tone={info.tone}>{info.label}</Badge>
      </div>

      {shop.status === "REJECTED" ? (
        <Card className="flex flex-col gap-3">
          {shop.rejectionReason ? <Notice tone="danger">السبب: {shop.rejectionReason}</Notice> : null}
          <form action={resubmitMerchantAction}>
            <Button type="submit" size="sm">إعادة إرسال للمراجعة</Button>
          </form>
        </Card>
      ) : null}

      {shop.status === "APPROVED" && packages.status === "ready" && packages.data.membership.current.state !== "ACTIVE" ? (
        <Link href="/merchant/packages" className="flex items-center gap-3 rounded-card border border-danger/40 bg-danger/5 p-4 font-bold text-ink">
          <Icon name="alert" className="size-5 shrink-0 text-danger" />
          اشتراك محلك منتهي، فالمحل مش ظاهر للعملاء. جدّد الاشتراك عشان يرجع يستقبل طلبات.
          <Icon name="chevronLeft" className="ms-auto size-5" />
        </Link>
      ) : null}
      {shop.status === "APPROVED" && packages.status === "ready" && packages.data.membership.freeTrialEndsAt ? (
        <Link href="/merchant/packages" className="flex items-center gap-3 rounded-card border border-brand/30 bg-brand-soft p-4 font-semibold text-ink">
          <Icon name="check" className="size-5 shrink-0 text-brand" />
          <span>الشهر المجاني فعّال لحد {new Date(packages.data.membership.freeTrialEndsAt).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" })} — استقبل الطلبات بدون رسوم أو شحن رصيد.</span>
          <Icon name="chevronLeft" className="ms-auto size-5 shrink-0" />
        </Link>
      ) : null}
      {shop.status === "APPROVED" && packages.status === "ready" && packages.data.membership.current.state === "ACTIVE" && !packages.data.membership.freeTrialEndsAt && packages.data.stars.balance < minimumBalance ? (
        <Link href="/merchant/packages" className="flex items-center gap-3 rounded-card border border-danger/40 bg-danger/5 p-4 font-semibold text-ink">
          <Icon name="alert" className="size-5 shrink-0 text-danger" />
          <span>استقبال طلبات المبيعات متوقف مؤقتًا: رصيدك {formatNumber(packages.data.stars.balance)} جنيه، والمطلوب {formatNumber(minimumBalance)} جنيه على الأقل حسب إعدادات رسوم الطلب. اشحن الرصيد لتفعيل الاستقبال.</span>
          <Icon name="chevronLeft" className="ms-auto size-5 shrink-0" />
        </Link>
      ) : null}
      {shop.status === "APPROVED" ? <PushPrompt text="يوصلك تنبيه بكل طلب جديد ورسالة من العميل، حتى والموقع مقفول." /> : null}
      {shop.status === "APPROVED" ? <ShopControls pausedUntil={isPaused(shop.pausedUntil) ? shop.pausedUntil!.toISOString() : null} prepMinutes={shop.prepMinutes} /> : null}

      {counts && counts.needsAction > 0 ? (
        <Link href="/merchant/orders?tab=new" className="flex items-center gap-3 rounded-card bg-accent p-4 font-bold text-navy-950 shadow-gold transition active:scale-[0.99]">
          <span className="relative flex size-3"><span className="absolute inline-flex size-full animate-ping rounded-full bg-navy-950 opacity-50" /><span className="relative inline-flex size-3 rounded-full bg-navy-950" /></span>
          عندك <span className="num">{formatNumber(counts.needsAction)}</span> {counts.needsAction === 1 ? "طلب مستني ردّك" : "طلبات مستنية ردّك"}
          <Icon name="chevronLeft" className="ms-auto size-5" />
        </Link>
      ) : null}

      {doneCount < checklist.length ? (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">كمّل صفحة نشاطك</h2>
              <p className="text-sm text-ink-muted">الصفحة الكاملة بتجيب طلبات أكتر. فاضل {formatNumber(checklist.length - doneCount)} من {formatNumber(checklist.length)}.</p>
            </div>
            <span className="num text-2xl font-bold text-accent-deep">{Math.round((doneCount / checklist.length) * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-canvas" aria-hidden="true">
            <div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {checklist.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className={`flex items-center gap-2.5 rounded-control border p-3 text-sm font-semibold ${c.done ? "border-line text-ink-muted" : "border-accent/40 bg-brand-soft/40 hover:border-accent"}`}>
                  <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${c.done ? "bg-success text-white" : "border-2 border-accent/60"}`}>{c.done ? <Icon name="check" className="size-3.5" /> : null}</span>
                  <span className={c.done ? "line-through" : ""}>{c.label}</span>
                  {c.done ? <span className="sr-only">(تم)</span> : <Icon name="chevronLeft" className="ms-auto size-4 text-accent-deep" />}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="المنتجات" icon="store" value={formatNumber(productTotal)} note={shop.status === "APPROVED" ? `${formatNumber(available)} متاح للطلب` : "تُدار بعد اعتماد النشاط"} />
        <StatCard label="طلبات النهارده" icon="box" tone="warning" value={formatNumber(today?.orders ?? 0)} note={today ? `مبيعات ${formatEgp(today.salesCents)} · ${formatNumber(counts?.active ?? 0)} بيتجهز` : undefined} />
        <SectionGate result={offers}>{(d) => <StatCard label="عروض جارية" icon="tag" tone="success" value={formatNumber(d.offers.filter((o) => o.state === "ACTIVE").length)} />}</SectionGate>
        <SectionGate result={packages}>{(d) => <StatCard label="الاشتراك" icon="star" tone={d.membership.current.state === "ACTIVE" ? "success" : "warning"} value={d.membership.current.state === "ACTIVE" ? `${formatNumber(d.membership.current.daysLeft ?? 0)} يوم` : "منتهي"} note={`الرصيد ${formatNumber(d.stars.balance)} جنيه`} />}</SectionGate>
      </div>

      {shop.status === "APPROVED" && (shop.businessType === "phones" || shop.businessType === "phone_repair") && <Link href="/merchant/repairs" className="flex items-center gap-3 rounded-card border border-accent/40 bg-surface p-4"><Icon name="smartphone" className="size-6 text-accent-deep" /><span><b>قسم صيانة الموبايلات</b><span className="block text-sm text-ink-muted">استلام الأجهزة والتقارير والتسليم</span></span></Link>}
      {shop.status === "APPROVED" && <Link href="/merchant/operations" className="flex items-center gap-3 rounded-card border border-accent/40 bg-surface p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-control bg-brand-soft text-accent-deep"><Icon name="chart" /></span>
        <span className="min-w-0 flex-1"><b>مركز العمليات ومختبر القرارات</b><span className="block text-sm text-ink-muted">تحليل الطلبات والربحية والمخزون والطاقة التشغيلية</span></span>
        <Icon name="chevronLeft" className="size-5 text-accent-deep"/>
      </Link>}

      {shop.status === "APPROVED" ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>إدارة محلك</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { href: "/merchant/orders", label: "الطلبات", icon: "box" as IconName, value: `${formatNumber(counts?.needsAction ?? 0)} مستني ردك`, alert: (counts?.needsAction ?? 0) > 0 },
              { href: "/merchant/operations", label: "مركز العمليات الذكي", icon: "zap" as IconName, value: "تحليل وتخطيط", alert: false },
              { href: "/merchant/products", label: "المنتجات", icon: "store" as IconName, value: hub && hub.unavailableProducts ? `${formatNumber(hub.unavailableProducts)} مقفول` : `${formatNumber(available)} متاح`, alert: false },
              { href: "/merchant/offers", label: "العروض", icon: "tag" as IconName, value: offers.status === "ready" ? `${formatNumber(offers.data.offers.filter((o) => o.state === "ACTIVE").length)} جاري` : "—", alert: false },
              { href: "/merchant/drivers", label: "السائقون", icon: "truck" as IconName, value: hub ? `${formatNumber(hub.activeDrivers)} شغال من ${formatNumber(hub.drivers)}` : "—", alert: false },
              { href: "/merchant/refunds", label: "الاسترداد", icon: "receipt" as IconName, value: hub ? (hub.overdueRefunds ? `${formatNumber(hub.overdueRefunds)} متأخر!` : `${formatNumber(hub.pendingRefunds)} مفتوح`) : "—", alert: Boolean(hub?.overdueRefunds) },
              { href: "/merchant/reviews", label: "التقييمات", icon: "star" as IconName, value: hub?.rating ? `${hub.rating}★ · ${formatNumber(hub.reviews30d)} جديد` : "لسه مفيش", alert: Boolean(hub?.rating && hub.rating < 4) },
              { href: "/merchant/notifications", label: "الإشعارات والشكاوى", icon: "bell" as IconName, value: hub ? `${formatNumber(hub.unreadNotifications)} جديد · ${formatNumber(hub.openComplaints)} شكوى` : "—", alert: Boolean(hub?.openComplaints) },
              { href: "/merchant/reports", label: "المدفوعات والتقارير", icon: "chart" as IconName, value: today ? `النهارده ${formatEgp(today.salesCents)}` : "—", alert: false },
              { href: "/merchant/packages", label: "الاشتراك والرصيد", icon: "star" as IconName, value: packages.status === "ready" ? (packages.data.membership.current.state === "ACTIVE" ? `${formatNumber(packages.data.membership.current.daysLeft ?? 0)} يوم باقي` : "منتهي") : "—", alert: packages.status === "ready" && packages.data.membership.current.state !== "ACTIVE" },
              { href: "/merchant/profile", label: "بيانات المحل والمواعيد", icon: "settings" as IconName, value: `${formatNumber(doneCount)}/${formatNumber(checklist.length)} مكتمل`, alert: false },
              { href: hub?.wanted.unanswered ? "/merchant/wanted?show=unanswered" : "/merchant/wanted", label: "قائمة المطلوب", icon: "search" as IconName, value: hub ? (hub.wanted.open ? `${formatNumber(hub.wanted.open)} عميل بيدوّر` : "مفيش جديد") : "—", alert: Boolean(hub?.wanted.unanswered) },
            ].map((s) => (
              <Link key={s.href} href={s.href} className={`flex items-center gap-3 rounded-card border bg-surface p-4 shadow-card hover:border-brand ${s.alert ? "border-danger/50" : "border-line"}`}>
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-control ${s.alert ? "bg-danger/10 text-danger" : "bg-brand-soft text-ink"}`}><Icon name={s.icon} /></span>
                <span className="min-w-0">
                  <span className="block font-semibold">{s.label}</span>
                  <span className={`num block truncate text-xs ${s.alert ? "font-bold text-danger" : "text-ink-muted"}`}>{s.value}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
