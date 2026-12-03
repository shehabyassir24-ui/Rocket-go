import type { Metadata } from "next";
import Link from "next/link";
import { Stars } from "@/components/rocket/stars";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { formatDateTime, formatNumber } from "@/lib/format";
import { requirePermission } from "@/server/auth/guards";
import { listReviewsForAdmin } from "@/server/reviews/service";
import { toggleReviewAction } from "./actions";

export const metadata: Metadata = { title: "تقييمات العملاء" };

export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { user } = await requirePermission("complaints.manage");
  const { show } = await searchParams;
  const filter = show === "hidden" ? { hidden: true } : show === "visible" ? { hidden: false } : {};
  const rows = await listReviewsForAdmin(user, filter);
  return (
    <>
      <PageHeader title="تقييمات العملاء" description="راجع التقييمات، وأخفِ المسيء منها. الإخفاء لا يحذف التقييم ويُسجَّل في سجل العمليات." />
      <TabLinks
        label="تصفية التقييمات"
        items={[
          { href: "/admin/reviews", label: "الكل", active: !show },
          { href: "/admin/reviews?show=visible", label: "الظاهرة", active: show === "visible" },
          { href: "/admin/reviews?show=hidden", label: "المخفية", active: show === "hidden" },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState icon="star" title="لا توجد تقييمات">ستظهر هنا تقييمات العملاء بعد تسليم الطلبات.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Card className="flex flex-col gap-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/shops/${r.shop.id}`} className="font-bold hover:underline">{r.shop.name}</Link>
                    <span className="num text-sm text-ink-muted">طلب #{formatNumber(r.orderNumber)}</span>
                    {r.hiddenAt ? <Badge tone="warning">مخفي</Badge> : <Badge tone="success">ظاهر</Badge>}
                  </div>
                  <Stars value={r.rating} />
                </div>
                <p className="text-sm text-ink-muted">بواسطة {r.author} · <span className="num">{formatDateTime(r.createdAt)}</span></p>
                {r.comment ? <p className="whitespace-pre-line rounded-control bg-canvas p-3 text-sm">{r.comment}</p> : null}
                <form action={toggleReviewAction}>
                  <input type="hidden" name="reviewId" value={r.id} />
                  <input type="hidden" name="hide" value={r.hiddenAt ? "0" : "1"} />
                  <button type="submit" className={r.hiddenAt ? "rounded-full border border-line-strong px-4 py-1.5 text-sm font-semibold hover:bg-canvas" : "rounded-full bg-danger-soft px-4 py-1.5 text-sm font-semibold text-danger-ink hover:bg-danger hover:text-white"}>
                    {r.hiddenAt ? "إظهار التقييم" : "إخفاء التقييم"}
                  </button>
                </form>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
