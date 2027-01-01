import type { ReactNode } from "react";
import type { CourierStatus, RepairStatus } from "@prisma/client";
import Link from "next/link";
import { formatEgp } from "@/lib/money";
import { repairLabels, activeReturnTrip } from "@/lib/repairs/rules";
import { courierLabels } from "@/server/courier/service";
import { formatDateTime } from "@/lib/format";

type Ticket = {
  id: string; number: number; device: string; issue: string; deviceValueCents: number | null;
  intakeCondition: string | null; diagnosis: string | null; repairCostCents: number | null; expectedReadyOn: Date | null;
  report: string | null; status: RepairStatus; receivedAt: Date | null; returnedAt: Date | null; updatedAt: Date;
  courierTrip: { number: number; status: CourierStatus; priceCents: number | null } | null;
};
export function formTicket(t: Ticket) {
  return { id: t.id, status: t.status, cost: t.repairCostCents, date: t.expectedReadyOn?.toISOString().slice(0,10) ?? "", diagnosis: t.diagnosis ?? "", revision: t.updatedAt.toISOString(), deliveryActive: activeReturnTrip(t.courierTrip?.status) };
}
function Detail({ label, value }: { label: string; value: string | null }) {
  return value ? <div className="rounded-control bg-surface-muted p-3"><h3 className="mb-1 text-xs font-semibold text-ink-muted">{label}</h3><p className="whitespace-pre-wrap break-words text-sm">{value}</p></div> : null;
}
export function RepairTicketCard({ ticket: t, subtitle, customer, children }: { ticket: Ticket; subtitle: string; customer?: boolean; children?: ReactNode }) {
  return <article className="space-y-4 rounded-card border border-line bg-surface p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><p className="text-xs font-semibold text-ink-muted">جهاز #{t.number} · {subtitle}</p><h2 className="mt-1 break-words text-xl font-bold">{t.device}</h2></div>
      <span className="rounded-full bg-brand-soft px-3 py-1.5 text-sm font-bold text-ink">{repairLabels[t.status]}</span>
    </div>
    <div className="grid gap-2 sm:grid-cols-3">
      <Detail label="قيمة الجهاز التقديرية" value={t.deviceValueCents === null ? "غير محددة" : formatEgp(t.deviceValueCents)} />
      <Detail label="تكلفة الصيانة" value={t.repairCostCents === null ? "غير محددة" : formatEgp(t.repairCostCents)} />
      <Detail label="ميعاد الجاهزية المتوقع" value={t.expectedReadyOn?.toISOString().slice(0,10) ?? "لم يحدد بعد"} />
    </div>
    <Detail label="العطل المطلوب فحصه" value={t.issue} />
    <Detail label="حالة الاستلام والملحقات" value={t.intakeCondition} />
    {t.receivedAt && <p className="text-sm text-ink-muted">تاريخ الاستلام: {formatDateTime(t.receivedAt.toISOString())}</p>}
    <Detail label="التشخيص" value={t.diagnosis} />
    <Detail label="تقرير الصيانة النهائي" value={t.report} />
    {t.courierTrip && <div className="rounded-control border border-line p-3 text-sm"><b>مشوار التسليم #{t.courierTrip.number}</b><p>{courierLabels[t.courierTrip.status]}{t.courierTrip.priceCents !== null ? " · " + formatEgp(t.courierTrip.priceCents) : ""}</p>{customer && <Link className="font-bold text-accent-deep underline" href="/courier">تابع المشوار وراجع عرض السعر</Link>}</div>}
    {t.returnedAt && <p className="text-sm text-ink-muted">تم التسليم: {formatDateTime(t.returnedAt.toISOString())}</p>}
    {children}
  </article>;
}
