import Link from "next/link";
import { requireRole } from "@/server/auth/guards";
import { listCustomerRepairs } from "@/server/repairs/service";
import { RepairTicketCard, formTicket } from "@/features/repairs/ticket";
import { CustomerRepairForm } from "@/features/repairs/forms";

export const metadata = { title: "أجهزة الصيانة" };
export default async function CustomerRepairsPage() {
  const { user } = await requireRole("CUSTOMER");
  const rows = await listCustomerRepairs(user);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold">أجهزة الصيانة بتاعتك</h1><p className="text-sm text-ink-muted">تابع الحالة والتكلفة والتقرير واطلب التوصيل بعد الجاهزية.</p></div><Link href="/explore?type=phone_repair" className="lc-btn">اطلب صيانة جديدة</Link></div>
    {!rows.length && <p className="rounded-card border border-line bg-surface p-5">لسه ما سجلتش جهاز للصيانة.</p>}
    {rows.map(t => <RepairTicketCard key={t.id} ticket={t} subtitle={t.merchant.name} customer>
      {t.status === "READY" && <p className="text-sm text-ink-muted">يمكنك الاستلام من المحل أو طلب توصيل لعنوانك. نسّق تكلفة الإصلاح مع المحل قبل الشحن.</p>}
      <CustomerRepairForm ticket={formTicket(t)} />
    </RepairTicketCard>)}
    {rows.length >= 100 && <p className="text-sm text-ink-muted">يعرض أحدث 100 سجل.</p>}
  </div>;
}
