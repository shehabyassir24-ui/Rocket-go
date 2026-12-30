import { db } from "@/lib/db";
import { requirePermission } from "@/server/auth/guards";
import { courierLabels } from "@/server/courier/service";
import { ManageTripForm } from "@/features/courier/forms";
import { formatEgp } from "@/lib/money";
import { formatCairo } from "@/lib/cairo-time";
import { PageHeader } from "@/components/ui/page-header";

export const dynamic = "force-dynamic";
export const metadata = { title: "مشاوير روكيت" };

const maps = (lat: number | null, lng: number | null) => lat == null || lng == null ? null : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
export default async function AdminCourierPage() {
  await requirePermission("settings.manage");
  const trips = await db.courierTrip.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { requester: { select: { name: true, phone: true } } } });
  const open = trips.filter(t => t.status !== "DELIVERED" && t.status !== "CANCELLED");
  return <div className="space-y-4">
    <PageHeader title="مشاوير روكيت" description="راجع السعر مع المندوب، أرسله للعميل، وسجّل حالة المشوار والتحصيل بعد التأكد." />
    <p className="text-sm text-ink-muted">إجمالي المشاوير المفتوحة في أحدث 200 طلب: {open.length}. التنسيق مع المندوب يدويًا في المرحلة الحالية.</p>
    {!trips.length && <p className="rounded-card border border-line bg-surface p-4">لسه مفيش مشاوير.</p>}
    {[...open, ...trips.filter(t => !open.includes(t))].map(t => <article className="space-y-3 rounded-card border border-line bg-surface p-4" key={t.id}>
      <div className="flex flex-wrap justify-between gap-2"><strong>#{t.number} · {courierLabels[t.status]}</strong><small>{formatCairo(t.createdAt)}</small></div>
      <p className="text-sm">{t.requester.name} · <a href={"tel:" + t.requester.phone} className="font-bold text-accent-deep"><bdi>{t.requester.phone}</bdi></a></p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[[t.pickup, maps(t.pickupLat, t.pickupLng), "الاستلام"], [t.dropoff, maps(t.dropoffLat, t.dropoffLng), "التسليم"]].map(([address, url, label]) => <div key={label} className="rounded-control bg-surface-muted p-3">
          <b>{label}</b><p className="break-words">{address}</p>{url && <a className="text-sm font-bold text-accent-deep" href={url} target="_blank" rel="noopener noreferrer">افتح الخريطة</a>}
        </div>)}
      </div>
      <p className="break-words text-sm">{t.detail}</p>
      {t.priceCents != null && <p className="text-sm">السعر {formatEgp(t.priceCents)} · مستحق المندوب {formatEgp(t.riderCents ?? 0)} · الهامش قبل التكاليف الأخرى {formatEgp(t.priceCents - (t.riderCents ?? 0))}</p>}
      {t.driverLabel && <p className="text-sm">المندوب: {t.driverLabel}</p>}
      <ManageTripForm id={t.id} status={t.status} />
    </article>)}
  </div>;
}
