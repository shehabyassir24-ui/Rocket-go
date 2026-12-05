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
            <Badge tone="info">الكمية: {r.quantity}</Badge>
            {r.areaLabel ? <Badge>التوصيل لـ{r.areaLabel}</Badge> : <Badge>المنطقة لسه متحددتش</Badge>}
            <Badge tone={r.offerCount ? "neutral" : "warning"}>{r.offerCount ? `${r.offerCount} محل قدّم عرض` : "محدش قدّم عرض لسه"}</Badge>
          </div>
          {r.description ? <p className="whitespace-pre-line text-sm leading-7">{r.description}</p> : null}
          <p className="text-xs text-ink-muted">رقم {r.number} · اتنشر {ageLabel(r.createdAt)} · مفتوح لحد {formatDate(r.expiresAt)}</p>
        </div>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-lg font-bold">{r.myOffer?.status === "PENDING" ? "عرضك" : "عندك؟ ابعت عرضك"}</h2>
        {r.myOffer?.status === "ACCEPTED" ? (
          <Notice tone="success">العميل اختار عرضك واتعمل طلب. تابعه من صفحة الطلبات.</Notice>
        ) : !r.live ? (
          <Notice tone="info">الطلب ده اتقفل{r.myOffer?.status === "DECLINED" ? " والعميل اختار عرض تاني" : ""}.</Notice>
        ) : !r.shopReady ? (
          <Notice tone="warning">لازم محلك يكون معتمد واشتراكه شغال علشان تقدّم عروض.</Notice>
        ) : (
          <>
            <p className="text-sm text-ink-muted">العميل هيشوف سعرك ووقت التجهيز والتوصيل جنب العروض التانية (المحلات التانية مش بتشوف أسعارك). لو اختارك، هيتعمل طلب عادي يدفعه وتأكده من صفحة الطلبات.</p>
            <OfferForm requestId={r.id} current={r.myOffer} defaultPrep={r.defaultPrepMinutes} />
          </>
        )}
      </Card>
    </div>
  );
}
