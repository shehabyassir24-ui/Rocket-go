import Link from "next/link";
import { requireRole } from "@/server/auth/guards";
import { getOwnMerchant } from "@/server/merchants/service";
import { listMerchantRepairs } from "@/server/repairs/service";
import { MerchantRepairForm, RepairVisibilityForm } from "@/features/repairs/forms";
import { RepairTicketCard, formTicket } from "@/features/repairs/ticket";

export const metadata = { title: "إدارة الصيانة" };
export default async function MerchantRepairsPage() {
  const { user } = await requireRole("MERCHANT");
  const shop = await getOwnMerchant(user);
  if (!shop || shop.status !== "APPROVED") return <p className="rounded-card border border-line bg-surface p-5">تتوفر الإدارة بعد اعتماد نشاطك. <Link href="/merchant/profile" className="font-bold text-accent-deep">بيانات النشاط</Link></p>;
  const rows = await listMerchantRepairs(user);
  const open = rows.filter(t => t.status !== "REQUESTED" && t.status !== "RETURNED" && t.status !== "CANCELLED");
  const incoming = rows.filter(t => t.status === "REQUESTED");
  const closed = rows.filter(t => t.status === "RETURNED" || t.status === "CANCELLED");
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold">إدارة صيانة الموبايلات</h1><p className="text-sm text-ink-muted">استلام الأجهزة، عروض الأسعار، التقارير والتسليم.</p></div><Link className="lc-btn" href="/merchant/products">قسم المبيعات</Link></div>
    {shop.businessType === "phones" ? <section className="space-y-3 rounded-card border border-line bg-surface p-4"><h2 className="font-bold">استقبال طلبات الصيانة</h2><RepairVisibilityForm enabled={shop.phoneRepairEnabled} /></section> : shop.businessType !== "phone_repair" && <p className="rounded-card border border-line p-4 text-sm">تقدر تتابع سجلاتك السابقة هنا. تفعيل طلبات جديدة متاح لمحلات الموبايلات فقط.</p>}
    {(shop.businessType === "phone_repair" || (shop.businessType === "phones" && shop.phoneRepairEnabled)) && <Link href={"/shops/" + shop.id + "/repair"} className="block rounded-card border border-accent/40 bg-surface p-4 font-bold text-accent-deep">رابط تسجيل جهاز للعميل — شاركه قبل الاستلام</Link>}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{([["طلبات استلام جديدة", incoming.length], ["الأجهزة المستلمة", open.length], ["السجل المغلق", closed.length]] as const).map(([label, n]) => <div key={label} className="rounded-card border border-line bg-surface p-4"><p className="text-sm text-ink-muted">{label}</p><p className="text-2xl font-bold">{n}</p></div>)}</div>
    {([["الأجهزة المستلمة", open], ["طلبات استلام جديدة", incoming], ["السجل المغلق", closed]] as const).map(([label, tickets]) => <section key={String(label)} className="space-y-3"><h2 className="text-lg font-bold">{String(label)}</h2>{tickets.map(t => <RepairTicketCard key={t.id} ticket={t} subtitle={t.customer.name}><MerchantRepairForm ticket={formTicket(t)} /></RepairTicketCard>)}{!tickets.length && <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">لا توجد أجهزة في هذه القائمة.</p>}</section>)}
    {rows.length >= 150 && <p className="text-sm text-ink-muted">يعرض أحدث 150 سجلًا حسب الحالة.</p>}
  </div>;
}
