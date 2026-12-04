import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadOrder } from "@/features/customer/data";
import { OrderDetailView } from "@/features/customer/orders-views";
import { ResultState } from "@/features/shared/result-state";
import { listMyComplaints } from "@/server/complaints/service";
import { getMyReviews } from "@/server/reviews/service";
import { requireRole } from "@/server/auth/guards";
import { getEnabledPaymentMethods } from "@/server/payments/methods";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "تفاصيل الطلب" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireRole("CUSTOMER");
  const { id } = await params;
  const result = await loadOrder(user, id.slice(0, 64));
  if (result.status !== "ready") return <ResultState result={result} />;
  if (!result.data) notFound();
  const methods = (await getEnabledPaymentMethods()).map((m) => ({ code: m.code, label: m.nameAr, receiverNumber: m.receiverNumber ?? null }));
  // Each shop's own receiving numbers (set in its profile) replace the platform's for that shop's suborder.
  const merchantIds = [...new Set(result.data.subOrders.map((s) => s.merchantId).filter((x): x is string => !!x))];
  const shops = await db.merchant.findMany({ where: { id: { in: merchantIds } }, select: { id: true, payVodafoneCash: true, payInstapay: true } });
  const shopPay = Object.fromEntries(shops.map((m) => [m.id, { vodafone_cash: m.payVodafoneCash, instapay: m.payInstapay }]));
  const mine = await listMyComplaints(user);
  const ids = new Set(result.data.subOrders.map((s) => s.id));
  const complaints = mine.filter((c) => ids.has(c.orderId)).map((c) => ({ id: c.id, orderId: c.orderId, subject: c.subject, status: c.status, adminResponse: c.adminResponse }));
  const reviews = (await getMyReviews(user, [...ids])).map((r) => ({ orderId: r.orderId, rating: r.rating, comment: r.comment, hidden: r.hiddenAt !== null }));
  return <OrderDetailView order={result.data} base="/account" methods={methods} shopPay={shopPay} complaints={complaints} reviews={reviews} />;
}
