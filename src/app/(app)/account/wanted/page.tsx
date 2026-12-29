import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { SafeImage } from "@/components/ui/safe-image";
import { EmptyState } from "@/components/ui/states";
import { formatEgp } from "@/lib/money";
import { ageLabel } from "@/lib/wanted/age";
import { requireRole } from "@/server/auth/guards";
import { listMyWanted } from "@/server/wanted/service";

export const metadata: Metadata = { title: "مطلوب: حاجات بدوّر عليها" };

export default async function MyWantedPage() {
  const { user } = await requireRole("CUSTOMER");
  const items = await listMyWanted(user);
  return (
    <div className="flex flex-col gap-5">
      <section className="rocket-hero relative overflow-hidden rounded-sheet bg-navy-950 p-6 text-white sm:p-8">
        <div className="relative z-[1] flex flex-col gap-3">
          <span className="w-fit rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-accent">مطلوب</span>
          <h1 className="text-2xl font-bold sm:text-3xl">مش لاقي حاجة؟ خلّي المحلات تدوّرلك</h1>
          <p className="max-w-2xl text-sm leading-7 text-silver">قطعة غيار، مقاس نادر، دوا ناقص، أي حاجة. صوّرها أو اكتب اسمها، والمحلات اللي عندها تبعتلك عروض بالسعر ووقت التجهيز والتوصيل، وانت تختار. ولو محدش لقاها، طلبك بيفضل في «قائمة المطلوب» لحد ما محل يلاقيها.</p>
          <Link href="/account/wanted/new" className="mt-1 flex w-fit items-center gap-2 rounded-full bg-accent px-5 py-2.5 font-bold text-navy-950 shadow-gold"><Icon name="plus" className="size-4" /> اطلب حاجة مش لاقيها</Link>
        </div>
      </section>

      {items.length === 0 ? (
        <EmptyState icon="search" title="لسه مطلبتش حاجة">أول ما تطلب، هتلاقي العروض هنا، وهيوصلك إشعار مع كل عرض جديد.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={`/account/wanted/${r.id}`}>
                <Card className="flex items-center gap-4 p-4 transition hover:shadow-card-hover">
                  <SafeImage src={r.hasImage ? `/api/v1/wanted/${r.id}/image` : null} alt="" className="size-16 shrink-0 rounded-control" fallbackIcon="search" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {r.targetName ? <Badge tone="info">خاص مع {r.targetName}</Badge> : null}
                    <p className="truncate font-bold">{r.title}{r.quantity > 1 ? ` × ${r.quantity}` : ""}</p>
                    <p className="text-xs text-ink-muted">رقم {r.number} · {ageLabel(r.createdAt)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 text-sm">
                    {r.status === "FULFILLED" ? <Badge tone="success">اتطلب</Badge> : r.status === "CLOSED" ? <Badge>مقفول</Badge> : r.expired ? <Badge tone="warning">خلصت مدته</Badge> : r.offerCount > 0 ? <Badge tone="info">{r.offerCount} عرض</Badge> : <Badge tone="warning">{r.targetName ? "مستني رد المحل" : "في قائمة المطلوب"}</Badge>}
                    {r.bestTotalCents !== null && r.status === "OPEN" ? <span className="text-xs text-ink-muted">أرخص عرض {formatEgp(r.bestTotalCents)}</span> : null}
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
