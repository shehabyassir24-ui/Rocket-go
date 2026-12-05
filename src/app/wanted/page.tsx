import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { SafeImage } from "@/components/ui/safe-image";
import { EmptyState } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { loadBusinessTypes } from "@/features/public/data";
import { ageLabel } from "@/lib/wanted/age";
import { isUnanswered } from "@/lib/wanted/rules";
import { getCurrentSession } from "@/server/auth/session";
import { listPublicWanted } from "@/server/wanted/service";

export const metadata: Metadata = {
  title: "قائمة المطلوب",
  description: "حاجات الناس بتدوّر عليها ومش لاقيينها: قطع غيار ومنتجات نادرة. عندك؟ سجّل محلك على روكت وابعت عرضك.",
};
export const dynamic = "force-dynamic";

export default async function PublicWantedPage({ searchParams }: { searchParams: Promise<{ show?: string; type?: string }> }) {
  const sp = await searchParams;
  const [types, session] = await Promise.all([loadBusinessTypes(), getCurrentSession()]);
  const type = types.find((t) => t.code === sp.type)?.code;
  const unansweredOnly = sp.show === "unanswered";
  const items = await listPublicWanted({ businessType: type, unansweredOnly });
  const labels = new Map(types.map((t) => [t.code, t.nameAr]));
  const role = session?.user.role;
  const now = new Date();
  const href = (id: string) => (role === "MERCHANT" ? `/merchant/wanted/${id}` : role === "CUSTOMER" ? "/account/wanted/new" : "/for-merchants");
  const q = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ show: sp.show, type, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/wanted${p.size ? `?${p}` : ""}`;
  };

  return (
    <SiteShell>
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-8 sm:px-6">
        <section className="rocket-hero relative overflow-hidden rounded-sheet bg-navy-950 p-6 text-white sm:p-10">
          <div className="relative z-[1] flex flex-col gap-3">
            <span className="w-fit rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-accent">قائمة المطلوب</span>
            <h1 className="text-2xl font-bold sm:text-4xl">الناس بتدوّر على دول ومش لاقيينهم</h1>
            <p className="max-w-2xl text-sm leading-7 text-silver">كل طلب هنا عميل حقيقي مستني حد يوفرله الحاجة دي. عندك محل وعندك منها؟ ابعت عرضك بالسعر ووقت التجهيز والتوصيل، ولو العميل اختارك يبقى أول بيعة جاهزة.</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {role === "MERCHANT" ? (
                <Link href="/merchant/wanted" className="flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 font-bold text-navy-950 shadow-gold"><Icon name="send" className="size-4" /> قدّم عروضك</Link>
              ) : (
                <>
                  <Link href="/for-merchants" className="flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 font-bold text-navy-950 shadow-gold"><Icon name="store" className="size-4" /> عندي محل: سجّلني</Link>
                  <Link href={role === "CUSTOMER" ? "/account/wanted/new" : "/register"} className="flex items-center gap-2 rounded-full border border-white/30 px-5 py-2.5 font-bold text-white"><Icon name="search" className="size-4" /> أنا كمان بدوّر على حاجة</Link>
                </>
              )}
            </div>
          </div>
        </section>

        <TabLinks
          label="تصفية"
          items={[
            { href: q({ show: undefined }), label: "كل الطلبات", active: !unansweredOnly },
            { href: q({ show: "unanswered" }), label: "محدش لقاها لسه", active: unansweredOnly },
            ...types.map((t) => ({ href: q({ type: type === t.code ? undefined : t.code }), label: t.nameAr, active: type === t.code })),
          ]}
        />

        {items.length === 0 ? (
          <EmptyState icon="search" title="مفيش طلبات هنا دلوقتي">ارجع بعد شوية، الطلبات بتتضاف كل يوم.</EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((r) => (
              <li key={r.id}>
                <Link href={href(r.id)} className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface transition hover:-translate-y-0.5 hover:shadow-card">
                  <SafeImage src={r.hasImage ? `/api/v1/wanted/${r.id}/image` : null} alt={r.title} className="aspect-[4/3] w-full" fallbackIcon="search" />
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <p className="font-bold leading-6">{r.title}{r.quantity > 1 ? ` × ${r.quantity}` : ""}</p>
                    {r.description ? <p className="line-clamp-2 text-sm text-ink-muted">{r.description}</p> : null}
                    <div className="mt-auto flex flex-wrap items-center gap-1 pt-1 text-xs text-ink-muted">
                      {isUnanswered({ createdAt: r.createdAt, offerCount: r.offerCount }, now) ? <Badge tone="warning">محدش لقاها لسه</Badge> : r.offerCount ? <Badge tone="info">{r.offerCount} عرض</Badge> : <Badge tone="success">جديد</Badge>}
                      {r.businessType ? <Badge>{labels.get(r.businessType) ?? r.businessType}</Badge> : null}
                      <span>{ageLabel(r.createdAt, now)}{r.areaLabel ? ` · ${r.areaLabel}` : ""}</span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SiteShell>
  );
}
