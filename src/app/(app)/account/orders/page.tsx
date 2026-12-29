import { PushPrompt } from "@/features/pwa/push-toggle";
import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { loadOrders } from "@/features/customer/data";
import { OrdersListView } from "@/features/customer/orders-views";
import { ResultState } from "@/features/shared/result-state";
import { requireRole } from "@/server/auth/guards";

export const metadata: Metadata = { title: "طلباتي" };

export default async function OrdersPage() {
  const { user } = await requireRole("CUSTOMER");
  const result = await loadOrders(user);
  return (
    <>
      <Link className="font-bold text-accent-deep underline" href="/account/wanted">طلباتي المكتوبة والمحادثات</Link>
      <PageHeader title="طلباتي" description="كل طلب رئيسي وطلباته الفرعية لكل نشاط." />
      <PushPrompt text="اعرف أول بأول لما طلبك يتقبل أو يخرج أو يوصل، حتى والموقع مقفول." />
      {result.status === "ready" ? <OrdersListView orders={result.data} base="/account" /> : <ResultState result={result} />}
    </>
  );
}
