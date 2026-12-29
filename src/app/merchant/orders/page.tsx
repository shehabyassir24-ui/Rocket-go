import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { TabLinks } from "@/components/ui/tab-links";
import { countMerchantOrderTabs, loadMerchantDriverOptions, loadMerchantOrders, type MerchantOrderTab } from "@/features/merchant/data";
import { MerchantOrdersView } from "@/features/merchant/views";
import { ResultState } from "@/features/shared/result-state";
import { requireRole } from "@/server/auth/guards";

export const metadata: Metadata = { title: "الطلبات" };

const TABS: { key: MerchantOrderTab; label: string }[] = [
  { key: "new", label: "جديدة" },
  { key: "active", label: "جاري تنفيذها" },
  { key: "done", label: "منتهية" },
];

export default async function MerchantOrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { user } = await requireRole("MERCHANT");
  const { tab: raw } = await searchParams;
  const tab: MerchantOrderTab = raw === "active" || raw === "done" ? raw : "new";
  const [result, drivers, counts] = await Promise.all([loadMerchantOrders(user, tab), loadMerchantDriverOptions(user).catch(() => []), countMerchantOrderTabs(user).catch(() => null)]);
  return (
    <>
      <Link className="font-bold text-accent-deep underline" href="/merchant/wanted?show=direct">طلبات خاصة لمحلي والمحادثات</Link>
      <PageHeader title="الطلبات" description="اقبل الطلبات الجديدة، وتابع التجهيز، وادخل على أي طلب تشوف تفاصيله والمحادثة مع العميل." />
      <TabLinks label="أقسام الطلبات" items={TABS.map((t) => ({ href: `/merchant/orders?tab=${t.key}`, label: t.label, active: t.key === tab, ...(counts ? { count: counts[t.key] } : {}) }))} />
      <div className="mt-4">
        {result.status === "ready" ? <MerchantOrdersView rows={result.data} drivers={drivers} tab={tab} /> : <ResultState result={result} />}
      </div>
    </>
  );
}
