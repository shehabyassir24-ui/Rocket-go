import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SafeImage } from "@/components/ui/safe-image";
import { EmptyState } from "@/components/ui/states";
import { formatDateTime } from "@/lib/format";
import { HideWanted } from "@/features/wanted/hide-button";
import { requirePermission } from "@/server/auth/guards";
import { listWantedForAdmin } from "@/server/wanted/service";

export const metadata: Metadata = { title: "قائمة المطلوب" };

export default async function AdminWantedPage() {
  const { user } = await requirePermission("complaints.manage");
  const rows = await listWantedForAdmin(user);
  const now = new Date();
  return (
    <>
      <PageHeader title="قائمة المطلوب" description="طلبات العملاء للحاجات اللي مش لاقيينها. أخفِ أي طلب مسيء أو لمنتج ممنوع؛ الإخفاء بيتسجل في سجل العمليات." />
      {rows.length === 0 ? (
        <EmptyState icon="search" title="مفيش طلبات لسه">هتظهر هنا أول ما العملاء يطلبوا.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Card className="flex items-start gap-3 p-4">
                <SafeImage src={r.imageKey && !r.closedByAdminId ? `/api/v1/wanted/${r.id}/image` : null} alt="" className="size-16 shrink-0 rounded-control" fallbackIcon="search" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="font-bold">#{r.number} · {r.title}</p>
                  {r.description ? <p className="text-sm text-ink-muted">{r.description}</p> : null}
                  <p className="text-xs text-ink-muted">{r.customer.name} · {formatDateTime(r.createdAt)} · {r._count.offers} عرض</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {r.closedByAdminId ? <Badge tone="danger">مخفي</Badge> : r.status === "FULFILLED" ? <Badge tone="success">اتطلب</Badge> : r.status === "CLOSED" ? <Badge>قفله العميل</Badge> : r.expiresAt <= now ? <Badge tone="warning">خلصت مدته</Badge> : <Badge tone="info">مفتوح</Badge>}
                  {!r.closedByAdminId && r.status !== "FULFILLED" ? <HideWanted requestId={r.id} /> : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
