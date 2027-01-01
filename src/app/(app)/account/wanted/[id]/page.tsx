import { OrderChat } from "@/features/chat/order-chat";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { SafeImage } from "@/components/ui/safe-image";
import { Notice } from "@/components/ui/states";
import { formatEgp } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { ageLabel } from "@/lib/wanted/age";
import { prepLabel } from "@/lib/wanted/rules";
import { AcceptOffer, AddPhoto, CloseRequest, ReopenRequest } from "@/features/wanted/request-actions";
import { listMyAddresses } from "@/server/addresses/service";
import { requireRole } from "@/server/auth/guards";
import { getMyWanted } from "@/server/wanted/service";

export const metadata: Metadata = { title: "عروض طلبك" };
export const dynamic = "force-dynamic";

export default async function MyWantedDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; photo?: string }> }) {
  const { user } = await requireRole("CUSTOMER");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [r, addresses] = await Promise.all([getMyWanted(user, id), listMyAddresses(user)]);
  const live = r.status === "OPEN" && !r.expired;
  const addr = addresses.map((a) => ({ id: a.id, label: a.label, line: a.line }));

  return (
    <div className="flex flex-col gap-5">
      <Link href="/account/wanted" className="flex w-fit items-center gap-1 text-sm font-bold text-ink-muted hover:text-ink"><Icon name="chevronRight" className="size-4" /> طلباتي في «مطلوب»</Link>
      {r.targetName ? <Notice tone="info">طلب خاص مع {r.targetName} بس. {live ? "اتفقوا هنا على الأصناف ومنطقة التوصيل، وأكّد السعر قبل الدفع." : ""}</Notice> : sp.new ? <Notice tone="success">اتنشر طلبك وبعتناه للمحلات. هيوصلك إشعار مع كل عرض، ولو محدش لقاه دلوقتي هيفضل في قائمة المطلوب {30} يوم.</Notice> : null}

      {sp.photo === "failed" && !r.hasImage ? <Notice tone="warning">طلبك اتنشر، لكن الصورة مرفعتش. اضغط «ضيف صورة» للمحاولة مرة تانية من غير ما تعمل طلب جديد.</Notice> : null}

      <Card className="flex flex-col gap-4 p-5 sm:flex-row">
        <SafeImage src={r.hasImage ? `/api/v1/wanted/${r.id}/image` : null} alt={r.title} className="aspect-square w-full shrink-0 rounded-card sm:w-40" fallbackIcon="search" />
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold">{r.title}{r.quantity > 1 ? ` × ${r.quantity}` : ""}</h1>
            {r.status === "FULFILLED" ? <Badge tone="success">اتطلب</Badge> : r.status === "CLOSED" ? <Badge>مقفول</Badge> : r.expired ? <Badge tone="warning">خلصت مدته</Badge> : <Badge tone="info">{r.targetName ? "طلب خاص" : "مفتوح للعروض"}</Badge>}
          </div>
          {r.description ? <p className="whitespace-pre-line text-sm leading-7 text-ink-muted">{r.description}</p> : null}
          <p className="text-xs text-ink-muted">رقم {r.number} · {ageLabel(r.createdAt)}{r.areaLabel ? ` · التوصيل لـ${r.areaLabel}` : ""}{live ? ` · مفتوح لحد ${formatDate(r.expiresAt)}` : ""}</p>
          <div className="mt-auto flex flex-wrap items-center gap-4">
            {live ? <AddPhoto requestId={r.id} has={r.hasImage} /> : null}
            {live ? <CloseRequest requestId={r.id} direct={Boolean(r.targetName)} /> : null}
            {!r.targetName && (r.status === "CLOSED" || r.expired) ? <ReopenRequest requestId={r.id} /> : null}
            {r.status === "FULFILLED" && r.parentOrderId && !r.orderCancelled ? <Link href={`/account/orders/${r.parentOrderId}`} className="rounded-full bg-navy-900 px-4 py-2 text-sm font-bold text-white">تابع طلبك</Link> : null}
            {!r.targetName && r.status === "FULFILLED" && r.orderCancelled ? <ReopenRequest requestId={r.id} label="الطلب اتلغى: رجّعه واختار محل تاني" /> : null}
          </div>
        </div>
      </Card>

      {r.targetName ? <OrderChat orderId={r.id} version={`${r.status}:${r.offers[0]?.updatedAt.toISOString() ?? ""}`} /> : null}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{r.targetName ? "عرض المحل" : "العروض"} {r.offers.length ? `(${r.offers.length})` : ""}</h2>
        {r.offers.length === 0 ? (
          r.targetName ? <Notice tone="info">{live ? "لما المحل يرد بالسعر هتلاقيه هنا." : "الطلب مقفول."}</Notice> :
          <Card className="flex flex-col items-center gap-2 p-8 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-accent/15 text-accent-deep"><Icon name="clock" className="size-7" /></span>
            <p className="font-bold">لسه مفيش عروض</p>
            <p className="max-w-md text-sm text-ink-muted">بعتنا طلبك للمحلات. ولو محدش عنده دلوقتي، طلبك ظاهر في «قائمة المطلوب»، وأي محل جديد ينضم ويلاقيها هيبعتلك عرض على طول.</p>
          </Card>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {r.offers.map((o) => (
              <li key={o.id}>
                <Card className={`flex h-full flex-col gap-3 p-4 ${o.status === "ACCEPTED" ? "ring-2 ring-success" : ""}`}>
                  <div className="flex items-start gap-3">
                    <SafeImage src={o.hasImage ? `/api/v1/shops/${o.merchantId}/image` : null} alt="" className="size-12 shrink-0 rounded-full" fallbackIcon="store" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <Link href={`/shops/${o.merchantId}`} className="truncate font-bold hover:underline">{o.merchantName}</Link>
                      <span className="text-xs text-ink-muted">{o.rating ? `★ ${o.rating.average} (${o.rating.count} تقييم)` : "محل جديد"}{o.merchantArea ? ` · ${o.merchantArea}` : ""}</span>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {o.badges.includes("cheapest") ? <Badge tone="success">الأرخص</Badge> : null}
                      {o.badges.includes("fastest") ? <Badge tone="info">الأسرع</Badge> : null}
                      {o.status === "ACCEPTED" ? <Badge tone="success">اخترته</Badge> : null}
                    </div>
                  </div>
                  <dl className="grid grid-cols-3 gap-2 rounded-control bg-canvas p-3 text-center text-sm">
                    <div><dt className="text-xs text-ink-muted">السعر</dt><dd className="num font-bold">{formatEgp(o.priceCents)}</dd></div>
                    <div><dt className="text-xs text-ink-muted">التوصيل</dt><dd className="num font-bold">{o.deliveryFeeCents ? formatEgp(o.deliveryFeeCents) : "مجاناً"}</dd></div>
                    <div><dt className="text-xs text-ink-muted">التجهيز</dt><dd className="font-bold">{prepLabel(o.prepMinutes)}</dd></div>
                  </dl>
                  {o.note ? <p className="text-sm leading-6">«{o.note}»</p> : null}
                  <p className="flex items-center justify-between text-sm"><span className="text-ink-muted">الإجمالي</span><span className="num text-lg font-bold">{formatEgp(o.totalCents)}</span></p>
                  {live && o.status === "PENDING" ? <div className="mt-auto"><AcceptOffer key={o.updatedAt.toISOString()} version={o.updatedAt.toISOString()} offerId={o.id} totalLabel={formatEgp(o.totalCents)} addresses={addr} /></div> : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
