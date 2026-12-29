import { OrderChat } from "@/features/chat/order-chat";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { SafeImage } from "@/components/ui/safe-image";
import { Notice } from "@/components/ui/states";
import { formatDate } from "@/lib/format";
import { ageLabel } from "@/lib/wanted/age";
import { OfferForm } from "@/features/wanted/offer-form";
import { requireRole } from "@/server/auth/guards";
import { getWantedForShop } from "@/server/wanted/service";

export const metadata: Metadata = { title: "طلب من قائمة المطلوب" };
export const dynamic = "force-dynamic";

export default async function MerchantWantedDetail({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireRole("MERCHANT");
  const { id } = await params;
  const r = await getWantedForShop(user, id);
  return (
    <div className="flex flex-col gap-5">
      <Link href="/merchant/wanted" className="flex w-fit items-center gap-1 text-sm font-bold text-ink-muted hover:text-ink"><Icon name="chevronRight" className="size-4" /> قائمة المطلوب</Link>
      <Card className="flex flex-col gap-4 p-5 sm:flex-row">
        <SafeImage src={r.hasImage ? `/api/v1/wanted/${r.id}/image` : null} alt={r.title} className="aspect-square w-full shrink-0 rounded-card sm:w-56" fallbackIcon="search" />
        <div className="flex flex-1 flex-col gap-2">
          <h1 className="text-xl font-bold">{r.title}</h1>
          <div className="flex flex-wrap gap-2">
            <Badge tone="info">{r.direct ? "خاص بمحلك" : `الكمية: ${r.quantity}`}</Badge>
            {r.direct ? null : r.areaLabel ? <Badge>التوصيل لـ{r.areaLabel}</Badge> : <Badge>المنطقة لسه متحددتش</Badge>}
            {r.direct ? null : <Badge tone={r.offerCount ? "neutral" : "warning"}>{r.offerCount ? `${r.offerCount} محل قدّم عرض` : "محدش قدّم عرض لسه"}</Badge>}
          </div>
          {r.description ? <p className="whitespace-pre-line text-sm leading-7">{r.description}</p> : null}
          <p className="text-xs text-ink-muted">رقم {r.number} · {ageLabel(r.createdAt)} · مفتوح لحد {formatDate(r.expiresAt)}</p>
        </div>
      </Card>

      {r.direct ? <OrderChat orderId={r.id} version={`${r.status}:${r.myOffer && ["PENDING", "ACCEPTED"].includes(r.myOffer.status) ? r.myOffer.updatedAt.toISOString() : ""}`} /> : null}
      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-lg font-bold">{r.myOffer?.status === "PENDING" ? "عرضك" : "عندك؟ ابعت عرضك"}</h2>
        {r.myOffer?.status === "ACCEPTED" ? (
          <Notice tone="success">العميل اختار عرضك واتعمل طلب. <Link className="font-bold underline" href={r.orderId ? `/merchant/orders/${r.orderId}` : "/merchant/orders"}>افتح الطلب وتابع الدفع والتجهيز</Link></Notice>
        ) : !r.live ? (
          <Notice tone="info">الطلب ده اتقفل{!r.direct && r.myOffer?.status === "DECLINED" ? " والعميل اختار عرض تاني" : ""}.</Notice>
        ) : !r.shopReady ? (
          <Notice tone="warning">لازم محلك يكون معتمد واشتراكه شغال علشان تقدّم عروض.</Notice>
        ) : (
          <>
            <p className="text-sm text-ink-muted">{r.direct ? "اتأكد من الأصناف ومنطقة العميل في الشات، وابعت السعر لكل الطلب وتكلفة التوصيل. استنى تأكيد الطلب والدفع قبل التجهيز." : "العميل هيشوف سعرك ووقت التجهيز والتوصيل جنب العروض التانية (المحلات التانية مش بتشوف أسعارك). لو اختارك، هيتعمل طلب عادي يدفعه وتأكده من صفحة الطلبات."}</p>
            <OfferForm requestId={r.id} current={r.myOffer} defaultPrep={r.defaultPrepMinutes} />
          </>
        )}
      </Card>
    </div>
  );
}
