import type { Metadata } from "next";
import { SiteShell } from "@/components/layout/site-shell";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { Icon } from "@/components/ui/icon";
import { formatEgp } from "@/lib/money";
import { loadBusinessTypes } from "@/features/public/data";
import { AddBasketButton } from "@/features/customer/add-basket-button";
import { suggestBaskets } from "@/server/ops/budget";

export const metadata: Metadata = { title: "اطلب بميزانيتك", description: "قول معاك كام وكام فرد، وروكت يجهزلك أحسن طلب من المحلات المفتوحة دلوقتي في حدود ميزانيتك شامل التوصيل." };
export const dynamic = "force-dynamic";

const QUICK = [100, 200, 300, 500];

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ budget?: string; people?: string; type?: string }> }) {
  const sp = await searchParams;
  const types = await loadBusinessTypes();
  const budget = Number(sp.budget);
  const people = Math.min(10, Math.max(1, Math.trunc(Number(sp.people) || 1)));
  const type = types.find((t) => t.code === sp.type)?.code;
  const asked = Number.isFinite(budget) && budget >= 20;
  const result = asked ? await suggestBaskets({ budgetEgp: budget, people, businessType: type }) : null;
  const field = "h-11 rounded-control border border-line bg-surface px-3 text-base";

  return (
    <SiteShell>
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader title="اطلب بميزانيتك" description="قولنا معاك كام وهتاكلوا كام فرد، وإحنا نجهزلك أحسن طلب من المحلات المفتوحة دلوقتي، شامل التوصيل." />
        <form method="get" className="grid gap-3 rounded-card border border-line bg-surface p-4 shadow-card sm:grid-cols-4 sm:items-end">
          <label className="flex flex-col gap-1 text-sm font-bold">الميزانية (جنيه)
            <input name="budget" type="number" min={20} max={5000} step={5} required defaultValue={asked ? budget : 200} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold">عدد الأفراد
            <input name="people" type="number" min={1} max={10} defaultValue={people} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-bold">النوع
            <select name="type" defaultValue={type ?? ""} className={field}>
              <option value="">أي حاجة</option>
              {types.map((t) => <option key={t.code} value={t.code}>{t.nameAr}</option>)}
            </select>
          </label>
          <button type="submit" className="flex h-11 items-center justify-center gap-2 rounded-full bg-navy-900 px-6 font-bold text-white hover:bg-navy-800"><Icon name="search" className="size-4" /> جهزلي طلب</button>
          <div className="flex flex-wrap gap-2 sm:col-span-4">
            {QUICK.map((q) => (
              <a key={q} href={`/budget?budget=${q}&people=${people}${type ? `&type=${type}` : ""}`} className="rounded-full border border-line px-3 py-1 text-sm font-bold hover:border-accent">{q} جنيه</a>
            ))}
          </div>
        </form>

        {result ? (
          result.baskets.length === 0 ? (
            <EmptyState icon="wallet" title={result.openShops === 0 ? "مفيش محلات مفتوحة دلوقتي في النوع ده" : "الميزانية دي مش مكفية أي طلب دلوقتي"}>
              {result.openShops === 0 ? "جرّب نوع تاني أو ارجع بعد شوية." : `جرّب تزود الميزانية شوية (التوصيل لوحده حوالي ${formatEgp(result.feeCents)}).`}
            </EmptyState>
          ) : (
            <section className="flex flex-col gap-3" aria-label="الطلبات المقترحة">
              <p className="text-sm text-muted">لقينا {result.baskets.length} اقتراح لـ{people} {people === 1 ? "فرد" : "أفراد"} بـ{formatEgp(Math.round(budget * 100))}. التوصيل {result.feeIsEstimate ? "تقريبي" : ""} {formatEgp(result.feeCents)} ومحسوب في الإجمالي، والأسعار شاملة العروض الشغالة.</p>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {result.baskets.map((b) => (
                  <li key={b.shopId} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
                    <div className="flex items-center justify-between gap-2">
                      <a href={`/shops/${b.shopId}`} className="text-lg font-bold hover:underline">{b.shopName}</a>
                      <span className="rounded-full bg-success/10 px-2 py-0.5 text-xs font-bold text-success">يتبقى {formatEgp(b.leftCents)}</span>
                    </div>
                    <ul className="flex flex-col gap-1 text-sm">
                      {b.lines.map((l) => (
                        <li key={l.productId} className="flex justify-between gap-2"><span>{l.quantity} × {l.name}</span><span className="text-muted">{formatEgp(l.priceCents * l.quantity)}</span></li>
                      ))}
                    </ul>
                    <div className="mt-auto flex flex-col gap-1 border-t border-line pt-2 text-sm">
                      <div className="flex justify-between"><span>المنتجات</span><span>{formatEgp(b.itemsCents)}</span></div>
                      <div className="flex justify-between"><span>التوصيل</span><span>{formatEgp(b.feeCents)}</span></div>
                      <div className="flex justify-between font-bold"><span>الإجمالي</span><span>{formatEgp(b.totalCents)}</span></div>
                    </div>
                    <AddBasketButton merchantId={b.shopId} merchantName={b.shopName} lines={b.lines} />
                  </li>
                ))}
              </ul>
            </section>
          )
        ) : null}
      </div>
    </SiteShell>
  );
}
