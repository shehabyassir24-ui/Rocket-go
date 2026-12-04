import type { Metadata } from "next";
import Link from "next/link";
import { Stars } from "@/components/rocket/stars";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Notice } from "@/components/ui/states";
import { formatDateTime, formatNumber } from "@/lib/format";
import { requireRole } from "@/server/auth/guards";
import { listMerchantReviews } from "@/server/reviews/service";
import { widthPct } from "@/lib/style-classes";

export const metadata: Metadata = { title: "تقييمات العملاء" };

export default async function MerchantReviewsPage() {
  const { user } = await requireRole("MERCHANT");
  const data = await listMerchantReviews(user);
  return (
    <>
      <PageHeader title="تقييمات العملاء" description="ما يقوله عملاؤك بعد استلام طلباتهم. التقييم متاح فقط لمن استلم طلبه من نشاطك." />
      {!data ? (
        <EmptyState icon="store" title="لم تُنشئ نشاطك بعد">أضف بيانات نشاطك أولاً من صفحة «بيانات النشاط».</EmptyState>
      ) : data.summary.count === 0 ? (
        <EmptyState icon="star" title="لا توجد تقييمات بعد">ستظهر هنا تقييمات العملاء بعد تسليم طلباتهم.</EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <Card className="flex flex-col gap-3 self-start">
            <p className="flex items-end gap-2"><span className="num text-5xl font-bold leading-none">{formatNumber(data.summary.average)}</span><span className="pb-1 text-sm text-ink-muted">من ٥</span></p>
            <Stars value={data.summary.average} size="size-5" />
            <p className="num text-sm text-ink-muted">{formatNumber(data.summary.count)} تقييم ظاهر</p>
            <ul className="flex flex-col gap-1.5">
              {data.summary.breakdown.map((b) => (
                <li key={b.stars} className="flex items-center gap-2 text-xs">
                  <span className="num w-3">{formatNumber(b.stars)}</span>
                  <Icon name="star" className="size-3 fill-accent text-accent" />
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-canvas"><span className={`block h-full rounded-full bg-accent ${widthPct((b.count / data.summary.count) * 100)}`} /></span>
                  <span className="num w-6 text-end text-ink-faint">{formatNumber(b.count)}</span>
                </li>
              ))}
            </ul>
            {data.hidden > 0 ? <Notice tone="info">أخفت الإدارة {formatNumber(data.hidden)} تقييماً مخالفاً، ولا يُحسب في المتوسط.</Notice> : null}
            <Link href="/legal/support" className="text-sm font-semibold text-accent-deep hover:underline">تقييم مسيء؟ تواصل مع الدعم</Link>
          </Card>
          <ul className="flex flex-col gap-3">
            {data.reviews.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-col gap-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{r.author}</span>
                    <Stars value={r.rating} size="size-3.5" />
                  </div>
                  {r.comment ? <p className="whitespace-pre-line text-sm text-ink-muted">{r.comment}</p> : <p className="text-sm text-ink-faint">بدون تعليق</p>}
                  <p className="num text-xs text-ink-faint">{formatDateTime(r.createdAt)}</p>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
