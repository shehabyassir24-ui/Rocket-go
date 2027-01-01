import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PageHeader, SectionTitle } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { formatNumber } from "@/lib/format";
import { formatPercent, TIER_LABELS_AR } from "@/lib/commission";
import { pickEffective } from "@/lib/effective";
import { requireRole } from "@/server/auth/guards";
import { listCategoryTree } from "@/server/catalog/categories";
import { listCommissionHistory } from "@/server/commissions/service";
import { listZones } from "@/server/delivery/zones";
import { db } from "@/lib/db";
import { adminWorkQueue } from "@/server/platform/work-queue";
import { listPaymentMethods } from "@/server/payments/methods";

export const metadata: Metadata = { title: "ملخص الإدارة" };

/** Summary built ONLY from existing, permission-checked services. Order/payment figures arrive with their services. */
export default async function AdminHomePage() {
  const { user } = await requireRole("ADMIN");
  const can = (p: Parameters<typeof hasPermission>[1]) => hasPermission(user, p);

  const [merchantCounts, zones, methods, history, tree] = await Promise.all([
    can("merchants.review") ? db.merchant.groupBy({ by: ["status"], _count: { _all: true } }) : null,
    can("settings.view") || can("settings.manage") ? listZones(user) : null,
    can("settings.view") || can("settings.manage") ? listPaymentMethods(user) : null,
    can("settings.view") || can("settings.manage") ? listCommissionHistory(user) : null,
    can("catalog.manage") ? listCategoryTree(user) : null,
  ]);

  const now = new Date();
  const pending = merchantCounts?.find(m => m.status === "PENDING_REVIEW")?._count._all ?? 0;
  const merchantTotal = merchantCounts?.reduce((n, m) => n + m._count._all, 0) ?? 0;
  const rate = (tier: "REGULAR" | "BUSINESS") => {
    const current = history ? pickEffective(history.filter((r) => r.tier === tier), now) : undefined;
    return current ? `${formatPercent(current.basisPoints)}%` : "غير مضبوطة";
  };

  const links = [
    can("users.view") ? { href: "/admin/users", label: "إدارة المستخدمين", icon: "users" as const } : null,
    can("merchants.review") ? { href: "/admin/merchants", label: "مراجعة التجار", icon: "store" as const } : null,
    can("catalog.manage") ? { href: "/admin/catalog", label: "التصنيفات وأنواع النشاط", icon: "grid" as const } : null,
    can("settings.view") || can("settings.manage") ? { href: "/admin/settings", label: "إعدادات المنصة", icon: "settings" as const } : null,
  ].filter((l) => l !== null);

  return (
    <>
      <PageHeader title={`أهلاً ${user.name}`} description="نظرة سريعة على حالة المنصة." />
      {can("settlements.manage") && <Link href="/admin/delivery-finance" className="lc-btn">تسويات مناديب روكيت</Link>}
      {hasPermission(user,"settings.manage") && <Link href="/admin/local" className="lc-btn">إدارة الصنايعية والإعلانات والأسعار</Link>}

      <Suspense fallback={<p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">جاري تحميل مهام التشغيل…</p>}>
        <WorkQueue actor={user} />
      </Suspense>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {merchantCounts ? <StatCard label="تجار بانتظار المراجعة" icon="store" tone={pending > 0 ? "warning" : "success"} value={formatNumber(pending)} note={`من ${formatNumber(merchantTotal)} تاجراً`} /> : null}
        {zones ? <StatCard label="مناطق التوصيل الفعّالة" icon="truck" value={formatNumber(zones.filter((z) => z.isActive).length)} /> : null}
        {methods ? <StatCard label="وسائل دفع مفعّلة" icon="wallet" tone={methods.some((m) => m.isEnabled) ? "success" : "danger"} value={formatNumber(methods.filter((m) => m.isEnabled).length)} note={methods.some((m) => m.isEnabled) ? undefined : "لا توجد وسيلة مفعّلة: لن يتمكن العملاء من الدفع"} /> : null}
        {tree ? <StatCard label="التصنيفات الرئيسية" icon="grid" tone="neutral" value={formatNumber(tree.length)} /> : null}
      </div>

      {history ? (
        <section className="flex flex-col gap-3">
          <SectionTitle action={<Link href="/admin/settings#commissions" className="text-sm font-semibold text-brand">تعديل</Link>}>العمولات الحالية</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["REGULAR", "BUSINESS"] as const).map((tier) => (
              <Card key={tier} className="flex items-center justify-between">
                <span className="font-semibold text-ink-muted">{TIER_LABELS_AR[tier]}</span>
                <span className="num text-2xl font-bold" dir="ltr">{rate(tier)}</span>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <SectionTitle>اختصارات</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 font-semibold shadow-card hover:border-brand">
              <span className="flex size-10 items-center justify-center rounded-control bg-brand-soft text-ink"><Icon name={l.icon} /></span>
              {l.label}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

async function WorkQueue({ actor }: { actor: Actor }) {
  const queue = await adminWorkQueue(actor);
  if (!queue.length) return null;
  return (
    <section className="space-y-3">
        <SectionTitle>متابعة التشغيل والنمو</SectionTitle>
        <p className="text-sm text-ink-muted">أعمال محتاجة متابعة الآن حسب صلاحياتك. الأعداد من قاعدة البيانات وقت فتح الصفحة.</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[...queue].sort((a, b) => Number(b.count > 0) - Number(a.count > 0)).map(item => <Link key={item.label} href={item.href} className="min-w-0 rounded-card border border-line bg-surface p-3 hover:border-accent sm:p-4">
            <p className="text-sm font-bold">{item.label}</p>
            <p className={`num mt-2 text-3xl font-bold ${item.count ? "text-accent-deep" : "text-ink-muted"}`}>{formatNumber(item.count)}</p>
            <p className="mt-1 text-xs text-ink-muted">{item.description}</p>
            <span className="mt-2 block text-xs font-bold text-accent-deep">متابعة ←</span>
          </Link>)}
        </div>
      </section>
  );
}
