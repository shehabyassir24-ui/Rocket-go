import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/rocket/status-badge";
import { OrderChat } from "@/features/chat/order-chat";
import { loadMerchantDriverOptions, loadMerchantOrder } from "@/features/merchant/data";
import { OrderControls } from "@/features/merchant/order-controls";
import { DELIVERY_STATUS, ORDER_STATUS, PAYMENT_STATUS, type DeliveryStatus, type OrderStatus, type PaymentStatus } from "@/features/shared/status";
import { LiveOrderMap } from "@/features/tracking/live-order-map";
import { formatDateTime, formatNumber } from "@/lib/format";
import { formatEgp } from "@/lib/money";
import { requireRole } from "@/server/auth/guards";

export const metadata: Metadata = { title: "تفاصيل الطلب" };

function eventLabel(field: string, value: string): string {
  if (field === "orderStatus") return ORDER_STATUS[value as OrderStatus]?.label ?? value;
  if (field === "paymentStatus") return `الدفع: ${PAYMENT_STATUS[value as PaymentStatus]?.label ?? value}`;
  if (field === "deliveryStatus") return `التوصيل: ${DELIVERY_STATUS[value as DeliveryStatus]?.label ?? value}`;
  return value;
}

export default async function MerchantOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireRole("MERCHANT");
  const { id } = await params;
  const [detail, drivers] = await Promise.all([loadMerchantOrder(user, id.slice(0, 64)), loadMerchantDriverOptions(user).catch(() => [])]);
  if (!detail) notFound();
  const { row, address } = detail;
  const onTheWay = ["DRIVER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"].includes(row.deliveryStatus);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/merchant/orders?tab=active" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-ink">
            <Icon name="chevronRight" className="size-4" /> الطلبات
          </Link>
          <h1 className="text-2xl font-bold">طلب <span className="num">#{formatNumber(row.number)}</span></h1>
          <p className="text-sm text-ink-muted num">{formatDateTime(row.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge status={ORDER_STATUS[row.orderStatus]} />
          <StatusBadge status={PAYMENT_STATUS[row.paymentStatus]} />
          <StatusBadge status={DELIVERY_STATUS[row.deliveryStatus]} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_24rem]">
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3">
            <h2 className="font-bold">المنتجات</h2>
            <ul className="divide-y divide-line">
              {row.items.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>{i.name} <span className="num text-ink-muted">× {formatNumber(i.quantity)}</span></span>
                  <span className="num font-semibold">{formatEgp(i.lineTotalCents)}</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-between border-t border-line pt-2 font-bold">
              <span>إجمالي المنتجات</span>
              <span className="num">{formatEgp(row.subtotalCents)}</span>
            </div>
            <p className="text-xs text-ink-muted">رسوم التوصيل <span className="num">{formatEgp(detail.deliveryFeeCents)}</span> بيدفعها العميل كاش للسائق.</p>
          </Card>

          <Card className="flex flex-col gap-2 text-sm">
            <h2 className="font-bold">العميل والتوصيل</h2>
            <p><span className="text-ink-muted">العميل: </span>{row.customerName ?? "—"}</p>
            {detail.customerPhone ? (
              <p>
                <span className="text-ink-muted">الموبايل: </span>
                <a href={`tel:${detail.customerPhone}`} className="ltr-isolate num font-semibold text-brand">{detail.customerPhone}</a>
              </p>
            ) : null}
            {address ? (
              <p>
                <span className="text-ink-muted">العنوان: </span>
                {address.line || (address.zone ? `منطقة ${address.zone}` : "—")}
                {address.line && address.zone ? <span className="text-ink-muted"> · {address.zone}</span> : null}
              </p>
            ) : null}
            {!detail.customerPhone ? <p className="text-xs text-ink-muted">رقم العميل وعنوانه بالتفصيل بيظهروا بعد ما تقبل الطلب.</p> : null}
            {row.driverName ? <p><span className="text-ink-muted">السائق: </span>{row.driverName}</p> : null}
            {detail.siblingShops.length ? (
              <p className="rounded-control bg-brand-soft px-3 py-2 text-xs">
                العميل طالب كمان من: {detail.siblingShops.join("، ")}. نفس السائق هيستلم من كل المحلات ويوصّلهم مرة واحدة.
              </p>
            ) : null}
          </Card>

          {onTheWay ? <LiveOrderMap orderId={row.id} viewer="shop" /> : null}

          <Card className="flex flex-col gap-3">
            <h2 className="font-bold">الإجراءات</h2>
            <OrderControls order={row} drivers={drivers} />
          </Card>

          <Card className="flex flex-col gap-2">
            <h2 className="font-bold">سجل الطلب</h2>
            <ol className="flex flex-col gap-2 border-s-2 border-line ps-4 text-sm">
              {detail.events.map((e, i) => (
                <li key={i} className="relative">
                  <span aria-hidden="true" className="absolute -start-[1.4rem] top-1.5 size-2.5 rounded-full bg-accent" />
                  <span className="font-semibold">{eventLabel(e.field, e.toValue)}</span>
                  <span className="num block text-xs text-ink-muted">{formatDateTime(e.at)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <OrderChat orderId={row.id} className="lg:sticky lg:top-4 lg:self-start" />
      </div>
    </div>
  );
}
