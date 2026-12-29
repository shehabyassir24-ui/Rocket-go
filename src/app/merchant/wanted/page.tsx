import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PageHeader } from "@/components/ui/page-header";
import { SafeImage } from "@/components/ui/safe-image";
import { EmptyState, Notice } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { formatEgp } from "@/lib/money";
import { ageLabel } from "@/lib/wanted/age";
import { isUnanswered } from "@/lib/wanted/rules";
import { requireRole } from "@/server/auth/guards";
import { listWantedBoard, type BoardFilter } from "@/server/wanted/service";

export const metadata: Metadata = { title: "قائمة المطلوب" };
export const dynamic = "force-dynamic";

const TABS: { id: BoardFilter; label: string }[] = [
  { id: "direct", label: "خاص بمحلي" },
  { id: "mine", label: "تناسب محلي" },
  { id: "unanswered", label: "محدش لقاها لسه" },
  { id: "all", label: "كل الطلبات" },
  { id: "offered", label: "عروضي" },
];
const OFFER_STATUS: Record<string, { label: string; tone: "info" | "success" | "neutral" | "warning" }> = {
  PENDING: { label: "عرضك مستني العميل", tone: "info" },
  ACCEPTED: { label: "العميل اختارك", tone: "success" },
  DECLINED: { label: "العميل اختار غيرك", tone: "neutral" },
  WITHDRAWN: { label: "سحبت عرضك", tone: "neutral" },
};

export default async function MerchantWantedPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { user } = await requireRole("MERCHANT");
  const { show } = await searchParams;
  const filter: BoardFilter = TABS.some((t) => t.id === show) ? (show as BoardFilter) : "mine";
  const board = await listWantedBoard(user, filter);
  const now = new Date();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="قائمة المطلوب" description="حاجات العملاء بيدوّروا عليها ومش لاقيينها. لو عندك أي حاجة منها ابعت عرضك بالسعر ووقت التجهيز والتوصيل، والعميل يختار." />
      {!board.shop.ready ? <Notice tone="warning">لازم محلك يكون معتمد واشتراكه شغال علشان تقدّم عروض. تقدر تتفرج على الطلبات دلوقتي.</Notice> : null}
      <TabLinks label="تصفية الطلبات" items={TABS.map((t) => ({ href: `/merchant/wanted?show=${t.id}`, label: t.label, active: filter === t.id }))} />
      {board.items.length === 0 ? (
        <EmptyState icon="search" title={filter === "offered" ? "لسه مقدمتش عروض" : "مفيش طلبات هنا دلوقتي"}>
          {filter === "offered" ? "افتح «تناسب محلي» وشوف العملاء بيدوّروا على إيه." : "أول ما عميل يطلب حاجة هيوصلك إشعار."}
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {board.items.map((r) => {
            const waiting = r.live && isUnanswered({ createdAt: r.createdAt, offerCount: r.offerCount }, now);
            return (
              <li key={r.id}>
                <Link href={`/merchant/wanted/${r.id}`}>
                  <Card className={`flex h-full gap-3 p-4 transition hover:shadow-card-hover ${waiting ? "border-accent/60" : ""}`}>
                    <SafeImage src={r.hasImage ? `/api/v1/wanted/${r.id}/image` : null} alt="" className="size-20 shrink-0 rounded-control" fallbackIcon="search" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      {r.direct ? <Badge tone="info">طلب خاص · افتح الشات</Badge> : null}
                      <p className="font-bold leading-6">{r.title}{r.quantity > 1 ? ` × ${r.quantity}` : ""}</p>
                      {r.description ? <p className="line-clamp-2 text-xs leading-5 text-ink-muted">{r.description}</p> : null}
                      <p className="mt-auto text-xs text-ink-muted">{ageLabel(r.createdAt, now)}{r.areaLabel ? ` · ${r.areaLabel}` : ""} · {r.offerCount ? `${r.offerCount} عرض` : "مفيش عروض"}</p>
                      <div className="flex flex-wrap gap-1">
                        {waiting ? <Badge tone="warning">محدش لقاها لسه</Badge> : null}
                        {r.myOffer ? <Badge tone={OFFER_STATUS[r.myOffer.status]!.tone}>{OFFER_STATUS[r.myOffer.status]!.label} · {formatEgp(r.myOffer.priceCents)}</Badge> : null}
                        {!r.live && !r.myOffer ? <Badge>اتقفل</Badge> : null}
                      </div>
                    </div>
                    <Icon name="chevronLeft" className="size-5 self-center text-ink-muted" />
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
