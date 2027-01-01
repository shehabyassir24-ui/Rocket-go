import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { formatEgp } from "@/lib/money";
import { formatCairo } from "@/lib/cairo-time";
import { getSetting } from "@/lib/settings";
import { requirePermission } from "@/server/auth/guards";
import { deliveryFinanceOverview } from "@/server/delivery-finance/service";
import { ReceiptForm } from "./receipt-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "تسويات مناديب روكيت" };

export default async function Page() {
  const { user } = await requirePermission("settlements.manage");
  const [data, rate] = await Promise.all([deliveryFinanceOverview(user), getSetting("orders.rocket_rider_percent")]);
  const fee = data.collected._sum.feeExpectedCents ?? 0;
  const share = data.collected._sum.rocketShareCents ?? 0;
  return <div className="grid gap-5">
    <PageHeader title="تسويات مناديب روكيت" description="كشف التحصيل النقدي لطلبات المحلات المؤهلة. مش مجرد توقعات ربح." />
    <section className="rounded-card border border-line bg-surface p-4">
      <p className="font-bold">{rate === null ? "تقسيم رسوم التوصيل غير مفعّل" : `النسبة للطلبات الجديدة: ${rate}٪ للمندوب · ${100-rate}٪ لروكيت`}</p>
      <p className="mt-2 text-sm text-ink-muted">النسبة تثبت عند القبول. لا تُحتسب الطلبات القديمة، أو سائقو المحلات، أو عروض التوصيل المجاني. التحصيل المسجل إقرار إداري وليس عملية دفع إلكتروني.</p>
      <Link href="/admin/settings" className="mt-3 inline-flex text-sm font-bold text-accent-deep underline">إعداد حصة المندوب بعد الاتفاق</Link>
    </section>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        ["إجمالي رسوم مؤهلة محصّلة", fee], ["حصة المناديب", fee-share], ["حصة روكيت المستحقة", data.open._sum.rocketShareCents ?? 0], ["حصة روكيت المستلمة", data.paid._sum.rocketShareCents ?? 0],
      ].map(([label, amount]) => <article className="rounded-card border border-line bg-surface p-3 sm:p-4" key={label}><p className="text-xs text-ink-muted">{label}</p><p className="num mt-2 text-lg font-bold sm:text-2xl">{formatEgp(Number(amount))}</p></article>)}
    </div>
    <h2 className="text-lg font-bold">بانتظار التسوية · {data.open._count} طلب</h2>
    <p className="text-sm text-ink-muted">أقدم 100 طلب مستحق. سجّل الاستلام لكل طلب بعد استلام حصته من المندوب.</p>
    {!data.rows.length && <p className="rounded-card border border-line bg-surface p-4 text-sm">مفيش مبالغ مستحقة للتسوية حاليًا.</p>}
    <div className="grid gap-3 lg:grid-cols-2">
      {data.rows.map(row => <article key={row.id} className="grid gap-3 rounded-card border border-line bg-surface p-4">
        <div className="flex justify-between gap-2"><b>#{row.order.number} · {row.order.merchant.name}</b><span className="num font-bold text-accent-deep">{formatEgp(row.rocketShareCents ?? 0)}</span></div>
        <p className="text-sm text-ink-muted">{row.driver?.user.name ?? "مندوب"} · {row.deliveredAt ? formatCairo(row.deliveredAt) : "—"}</p>
        <p className="text-sm">رسوم محصّلة: {formatEgp(row.feeExpectedCents)}</p>
        <ReceiptForm id={row.id} />
      </article>)}
    </div>
    <details className="rounded-card border border-line bg-surface p-4">
      <summary className="cursor-pointer font-bold">سجل المبالغ المستلمة · {data.paid._count} تسوية</summary>
      <p className="my-2 text-xs text-ink-muted">أحدث 100 تسوية مع مرجع الاستلام.</p>
      {data.paidRows.length === 0 && <p className="text-sm text-ink-muted">لم يتم تسجيل أي تحصيل مؤهل بعد.</p>}
      <ul className="grid gap-2">{data.paidRows.map(row => <li key={row.id} className="rounded-control border border-line p-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><b>#{row.order.number} · {row.driver?.user.name ?? "مندوب"}</b><b>{formatEgp(row.rocketShareCents ?? 0)}</b></div>
        <p className="mt-1 break-words text-ink-muted">{row.rocketSettledAt ? formatCairo(row.rocketSettledAt) : "—"} · المرجع: {row.rocketSettlementRef}</p>
      </li>)}</ul>
    </details>
    <section className="grid gap-3">
      <h2 className="text-lg font-bold">حالات تحتاج مراجعة · {data.reviewCount}</h2>
      <p className="text-sm text-ink-muted">لا تدخل في المبالغ المستحقة. أحدث 50 حالة لم يتم فيها التحصيل أو بها توصيل مجاني.</p>
      {data.reviewRows.map(r => <article className="rounded-card border border-line bg-surface p-3 text-sm" key={r.id}>
        <b>#{r.order.number} · {r.order.merchant.name}</b><p>{r.driver?.user.name ?? "مندوب"} · {r.order.rewardKind === "FREE_DELIVERY" ? "عرض توصيل مجاني" : "تحصيل استثنائي"}</p>
        {r.exceptionNote && <p className="break-words text-ink-muted">{r.exceptionNote}</p>}
      </article>)}
      <Link className="text-sm font-semibold text-accent-deep underline" href="/admin/orders">متابعة الطلبات</Link>
    </section>
  </div>;
}
