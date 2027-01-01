import Link from "next/link";
import { db } from "@/lib/db";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/server/auth/guards";
import { formatEgp } from "@/lib/money";
import { config } from "@/features/local/data";
import { RevenueCalculator } from "@/features/admin/revenue-calculator";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";
export const metadata = { title: "مركز الإيرادات" };

export default async function RevenuePage() {
  const { user } = await requirePermission("settings.manage");
  const [c, plan, approved, pending, memberships, membershipPending, credits, paid, due, priority, deliveries, courier] = await Promise.all([
    config(),
    db.membershipPlan.findFirst({ where: { isActive: true, durationDays: 30 }, orderBy: { priceCents: "asc" }, select: { priceCents: true } }),
    db.localAd.aggregate({ where: { end: { not: null } }, _sum: { cost: true }, _count: true }),
    db.localAd.aggregate({ where: { status: "pending", end: null }, _sum: { cost: true }, _count: true }),
    db.membershipPurchase.aggregate({ where: { status: "APPROVED" }, _sum: { priceCentsSnap: true }, _count: true }),
    db.membershipPurchase.aggregate({ where: { status: "PENDING" }, _sum: { priceCentsSnap: true }, _count: true }),
    db.planPurchase.aggregate({ where: { status: "APPROVED" }, _sum: { priceCentsSnap: true }, _count: true }),
    db.commissionSettlement.aggregate({ where: { status: "PAID" }, _sum: { netDueCents: true }, _count: true }),
    db.commissionSettlement.aggregate({ where: { status: "ISSUED" }, _sum: { netDueCents: true }, _count: true }),
    db.localAd.aggregate({ where: { priority: true, end: { not: null } }, _sum: { cost: true }, _count: true }),
    db.order.aggregate({ where: { deliveryStatus: "DELIVERED" }, _sum: { deliveryFeeCents: true }, _count: true }),
    db.courierTrip.aggregate({ where: { status: "DELIVERED", collectedAt: { not: null } }, _sum: { priceCents: true, riderCents: true }, _count: true }),
  ]);
  const entries = [
    { name: "حجوزات الإعلانات المعتمدة", total: approved._sum.cost, count: approved._count, note: "بما يشمل الإعلانات المميزة والمنتهية والموقوفة", link: "/admin/local" },
    { name: "اشتراكات التجار المعتمدة", total: memberships._sum.priceCentsSnap, count: memberships._count, note: "تحويلات تمت مراجعتها", link: "/admin/packages" },
    { name: "باقات الرصيد المعتمدة", total: credits._sum.priceCentsSnap, count: credits._count, note: "قيمة بيع الرصيد وليس استهلاكه", link: "/admin/payments" },
    { name: "تسويات العمولات المدفوعة", total: paid._sum.netDueCents, count: paid._count, note: "صافي المسجل في التسويات، شامل التعديلات", link: "/admin/settings#commissions" },
  ];
  return <div className="flex flex-col gap-5">
    <PageHeader title="مركز الإيرادات" description="متابعة الحجوزات والتحويلات المعتمدة ومراجعة الجدوى قبل تغيير الأسعار." />
    <p className="rounded-control border border-line bg-surface-muted p-3 text-sm text-ink-muted">الأرقام تراكمية من سجلات المنصة. الاعتماد الإداري لا يساوي إيرادًا صافيًا بعد التكاليف والاستردادات. رسوم التوصيل تخص التشغيل وقد تشمل مستحقات الغير.</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {entries.map(e => <Link key={e.name} href={e.link} className="rounded-card border border-line bg-surface p-4 hover:border-accent motion-safe:transition-colors">
        <p className="text-sm font-bold">{e.name}</p><p className="num mt-2 text-2xl font-bold text-accent-deep">{formatEgp(e.total ?? 0)}</p><p className="mt-1 text-xs text-ink-muted">{e.count} سجل · {e.note}</p>
      </Link>)}
    </div>
    <section className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-card border border-line bg-surface p-4">
        <h2 className="font-bold">بانتظار التحصيل أو المراجعة</h2>
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-2 text-sm">
          <dt>إعلانات ({pending._count})</dt><dd>{formatEgp(pending._sum.cost ?? 0)}</dd>
          <dt>اشتراكات ({membershipPending._count})</dt><dd>{formatEgp(membershipPending._sum.priceCentsSnap ?? 0)}</dd>
          <dt>تسويات صادرة ({due._count})</dt><dd>{formatEgp(due._sum.netDueCents ?? 0)}</dd>
        </dl>
      </div>
      <div className="rounded-card border border-line bg-surface p-4">
        <h2 className="font-bold">مؤشرات التشغيل</h2>
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-2 text-sm">
          <dt>حجوزات مميزة معتمدة (ضمن الإعلانات)</dt><dd>{formatEgp(priority._sum.cost ?? 0)}</dd>
          <dt>رسوم توصيل الطلبات المسلَّمة ({deliveries._count})</dt><dd>{formatEgp(deliveries._sum.deliveryFeeCents ?? 0)}</dd>
        </dl>
        <p className="mt-3 text-xs text-ink-muted">المؤشرين منفصلين عن صافي الربح ومش مضافين لإجمالي الإيراد.</p>
      </div>
    </section>
    <Link href="/admin/courier" className="rounded-card border border-line bg-surface p-4">
      <h2 className="font-bold">مشاوير روكيت · {courier._count} مشوار تم تأكيد تحصيله</h2>
      <p className="mt-2 text-sm">القيمة المحصلة {formatEgp(courier._sum.priceCents ?? 0)} · مستحقات المندوبين {formatEgp(courier._sum.riderCents ?? 0)} · الهامش قبل بقية التكاليف {formatEgp((courier._sum.priceCents ?? 0) - (courier._sum.riderCents ?? 0))}</p>
    </Link>
    {hasPermission(user, "settlements.manage") && <Link href="/admin/delivery-finance" className="lc-btn">كشف حصة روكيت من طلبات المحلات وتحصيل المناديب</Link>}
    <RevenueCalculator dailyAd={c.daily} premiumAd={c.daily + c.priorityDaily} monthlyMerchant={plan?.priceCents ?? 0} />
    <div className="flex flex-wrap gap-3">
      <Link className="lc-btn" href="/admin/settings#delivery">أسعار مناطق التوصيل</Link>
      <Link className="lc-btn" href="/admin/local">أسعار الإعلانات والخدمات</Link>
      <Link className="lc-btn" href="/admin/packages">إدارة الباقات والاشتراكات</Link>
    </div>
  </div>;
}
