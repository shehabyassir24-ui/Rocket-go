import { formatEta } from "@/lib/eta";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, Notice } from "@/components/ui/states";
import { OrderTimeline } from "@/components/rocket/order-timeline";
import { StatusBadge } from "@/components/rocket/status-badge";
import { DELIVERY_STATUS, ORDER_STATUS, PAYMENT_STATUS, REFUND_STATUS } from "@/features/shared/status";
import type { MainOrderView, SubOrderView } from "@/features/shared/types";
import { formatDateTime, formatNumber } from "@/lib/format";
import { formatEgp } from "@/lib/money";
import { Icon } from "@/components/ui/icon";
import { ChatToggle } from "@/features/chat/chat-toggle";
import { ReorderButton } from "./reorder-button";
import { LiveOrderMap } from "@/features/tracking/live-order-map";
import { CancelControl, ComplaintForm, PayForm, ReviewForm, type PayMethod } from "./order-actions";

export function OrdersListView({ orders, base }: { orders: MainOrderView[]; base: string }) {
  if (orders.length === 0) {
    return <EmptyState icon="box" title="لا توجد طلبات بعد">عند تأكيد أول طلب سيظهر هنا مع طلباته الفرعية.</EmptyState>;
  }
  return (
    <ul className="flex flex-col gap-4">
      {orders.map((o) => (
        <li key={o.id}>
          <Card className="flex flex-col gap-3 p-0">
            <Link href={`${base}/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 hover:text-brand">
              <span className="text-lg font-bold">طلب <span className="num">#{formatNumber(o.number)}</span></span>
              <span className="num text-sm text-ink-muted">{formatDateTime(o.createdAt)}</span>
            </Link>
            <ul className="flex flex-col divide-y divide-line border-t border-line">
              {o.subOrders.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                  <span className="font-semibold">{s.merchantName}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={ORDER_STATUS[s.orderStatus]} />
                    <StatusBadge status={PAYMENT_STATUS[s.paymentStatus]} />
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between rounded-b-card bg-surface-muted px-5 py-3 text-sm">
              <span className="text-ink-muted">الإجمالي مع التوصيل</span>
              <span className="num font-bold">{formatEgp(o.totalCents)}</span>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

const COMPLAINT_STATUS: Record<string, string> = { OPEN: "جديدة", IN_REVIEW: "قيد المراجعة", RESOLVED: "تم الحل", DISMISSED: "مرفوضة" };

export interface ReviewNote {
  orderId: string;
  rating: number;
  comment: string | null;
  hidden: boolean;
}

export interface ComplaintNote {
  id: string;
  orderId: string;
  subject: string;
  status: string;
  adminResponse: string | null;
}

export type ShopPay = Record<string, Record<string, string | null>>;

/** The shop's own number wins over the platform's for each method. */
function methodsFor(methods: PayMethod[], own: Record<string, string | null> | undefined): PayMethod[] {
  if (!own) return methods;
  return methods.map((m) => (own[m.code] ? { ...m, receiverNumber: own[m.code]!, ownedByShop: true } : m));
}

function SubOrderCard({ s, methods, complaints, review }: { s: SubOrderView; methods: PayMethod[]; complaints?: ComplaintNote[]; review?: ReviewNote }) {
  const needsReceipt = s.paymentStatus === "NOT_REQUIRED_YET" || s.paymentStatus === "REJECTED";
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{s.merchantName} <span className="num text-sm font-normal text-ink-muted">#{formatNumber(s.number)}</span></h3>
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={ORDER_STATUS[s.orderStatus]} />
          <StatusBadge status={DELIVERY_STATUS[s.deliveryStatus]} />
          {s.driverName ? <span className="text-sm font-semibold text-ink-muted">السائق: {s.driverName}</span> : null}
          {s.refundStatus !== "NONE" ? <StatusBadge status={REFUND_STATUS[s.refundStatus]} /> : null}
        </div>
      </div>

      {s.handoffCode ? (
        <div className="flex flex-wrap items-center gap-4 rounded-control border-2 border-dashed border-accent bg-accent/10 px-4 py-3">
          <Icon name="shield" className="size-6 shrink-0 text-accent-deep" />
          <div className="flex-1">
            <p className="text-sm font-bold">كود الاستلام</p>
            <p className="text-xs text-ink-muted">قوله للسائق بس لما الطلب يبقى في إيدك. من غيره الطلب مش هيتقفل كـ«اتسلّم»، فمحدش يقدر يقول إنه وصلك وهو موصلش.</p>
          </div>
          <b className="num text-3xl tracking-[0.3em] ltr-isolate" aria-label="كود الاستلام">{s.handoffCode}</b>
        </div>
      ) : null}

      {s.eta ? (
        <div className="flex items-center gap-3 rounded-control bg-brand-soft px-4 py-3">
          <Icon name="clock" className="size-5 shrink-0 text-accent-deep" />
          <p className="text-sm">
            متوقع يوصلك خلال <b className="num">{formatEta(s.eta)}</b>
            <span className="block text-xs text-ink-muted">تقدير حسب وقت تجهيز المحل والمسافة ومكان السائق</span>
          </p>
        </div>
      ) : null}

      <ul className="flex flex-col gap-1.5 text-sm">
        {s.items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3">
            <span>{i.name} <span className="num text-ink-muted">× {formatNumber(i.quantity)}</span></span>
            <span className="num font-semibold">{formatEgp(i.lineTotalCents)}</span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-3 border-t border-line pt-2 font-bold">
          <span>منتجات هذا النشاط</span>
          <span className="num">{formatEgp(s.subtotalCents)}</span>
        </li>
      </ul>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h4 className="font-bold">الدفع</h4>
          <StatusBadge status={PAYMENT_STATUS[s.paymentStatus]} />
          {s.payment ? (
            <p className="text-sm text-ink-muted">
              {s.payment.methodLabel} · <span className="num">{formatEgp(s.payment.amountCents)}</span>
              {s.payment.referenceNo ? <> · <span className="ltr-isolate num">{s.payment.referenceNo}</span></> : null}
              <br />
              <span className="num text-xs">أُرسل {formatDateTime(s.payment.submittedAt)}</span>
            </p>
          ) : null}
          {needsReceipt && s.orderStatus === "AWAITING_PAYMENT" ? <PayForm orderId={s.id} merchantName={s.merchantName} amountCents={s.totalCents ?? s.subtotalCents} methods={methods} /> : null}
          {s.paymentStatus === "REJECTED" ? <Notice tone="danger">رفض النشاط الإيصال السابق. أرسل إيصالاً صحيحاً.</Notice> : null}
        </div>
        <div className="flex flex-col gap-3">
          <h4 className="font-bold">مسار الطلب</h4>
          <OrderTimeline steps={s.events} label={`مسار طلب ${s.merchantName}`} />
          {s.orderStatus === "AWAITING_PAYMENT" || s.orderStatus === "AWAITING_MERCHANT_APPROVAL" ? <CancelControl orderId={s.id} mode="direct" /> : null}
          {s.orderStatus === "APPROVED" || s.orderStatus === "PREPARING" || s.orderStatus === "READY" ? <CancelControl orderId={s.id} mode="request" /> : null}
          {s.orderStatus === "CANCELLATION_REQUESTED" ? <Notice tone="info">طلب الإلغاء بانتظار رد النشاط.</Notice> : null}
        </div>
      </div>
      {s.merchantId && ["DELIVERED", "CANCELLED", "REJECTED"].includes(s.orderStatus) ? <ReorderButton merchantId={s.merchantId} merchantName={s.merchantName} items={s.items} /> : null}
      <ChatToggle orderId={s.id} label={`كلّم ${s.merchantName}`} />
      {s.orderStatus === "DELIVERED" ? <ReviewForm orderId={s.id} merchantName={s.merchantName} initial={review} /> : null}
      <ComplaintForm orderId={s.id} />
      {(complaints ?? []).map((c) => (
        <Notice key={c.id} tone={c.status === "RESOLVED" ? "success" : "info"}>
          شكوى «{c.subject}» — {COMPLAINT_STATUS[c.status] ?? c.status}{c.adminResponse ? `: ${c.adminResponse}` : ""}
        </Notice>
      ))}
    </Card>
  );
}

export function OrderDetailView({ order, base, methods = [], shopPay = {}, complaints = [], reviews = [] }: { order: MainOrderView; base: string; methods?: PayMethod[]; shopPay?: ShopPay; complaints?: ComplaintNote[]; reviews?: ReviewNote[] }) {
  const productsTotal = order.subOrders.reduce((n, s) => n + s.subtotalCents, 0);
  return (
    <div className="flex flex-col gap-5">
      <Link href={`${base}/orders`} className="flex w-fit items-center gap-1 text-sm font-semibold text-brand">
        <Icon name="chevronRight" className="size-4" />
        كل الطلبات
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-2xl font-bold">طلب <span className="num">#{formatNumber(order.number)}</span></h1>
        <span className="num text-sm text-ink-muted">{formatDateTime(order.createdAt)}</span>
      </div>
      <p className="text-sm text-ink-muted">التوصيل إلى: {order.addressLine}</p>
      {(() => {
        // One driver carries every shop of this order, so one map is enough.
        const moving = order.subOrders.find((s) => ["DRIVER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"].includes(s.deliveryStatus));
        return moving ? <LiveOrderMap orderId={moving.id} /> : null;
      })()}

      {order.subOrders.map((s) => <SubOrderCard key={s.id} s={s} methods={methodsFor(methods, s.merchantId ? shopPay[s.merchantId] : undefined)} complaints={complaints.filter((c) => c.orderId === s.id)} review={reviews.find((r) => r.orderId === s.id)} />)}

      <Card className="flex flex-col gap-2 text-sm">
        <h2 className="text-lg font-bold">الحساب</h2>
        <div className="flex justify-between"><span className="text-ink-muted">إجمالي المنتجات (لكل نشاط تحويل مستقل)</span><span className="num font-semibold">{formatEgp(productsTotal)}</span></div>
        <div className="flex justify-between"><span className="text-ink-muted">رسوم التوصيل</span><span className="num font-semibold">{formatEgp(order.deliveryFeeCents)}</span></div>
        <div className="flex justify-between border-t border-line pt-2 text-base"><span className="font-bold">الإجمالي</span><span className="num font-bold">{formatEgp(order.totalCents)}</span></div>
        <Badge className="w-fit">المبالغ كما سجّلها الخادم</Badge>
      </Card>
    </div>
  );
}
