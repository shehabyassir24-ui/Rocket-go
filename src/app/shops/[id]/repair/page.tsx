import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/layout/site-shell";
import { Icon } from "@/components/ui/icon";
import { getRepairShop } from "@/server/repairs/service";
import { getCurrentSession } from "@/server/auth/session";
import { RepairRequestForm } from "@/features/repairs/forms";

export const metadata = { title: "صيانة الموبايلات" };
export default async function ShopRepairPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [shop, session] = await Promise.all([getRepairShop(id), getCurrentSession()]);
  if (!shop) notFound();
  return <SiteShell><div className="mx-auto max-w-page space-y-5 p-4 sm:p-6">
    <Link href={"/shops/" + shop.id} className="text-sm font-bold text-accent-deep">← صفحة المحل والمبيعات</Link>
    <header className="space-y-3 rounded-card bg-navy-900 p-5 text-white">
      <div className="flex items-center gap-2 text-accent"><Icon name="smartphone" className="size-6" /><span>صيانة الموبايلات</span></div>
      <h1 className="text-2xl font-bold">{shop.name}</h1>
      {shop.address && <p className="text-sm text-silver">{shop.address}</p>}
      <div className="grid gap-2 sm:grid-cols-3">{["استلام وفحص الجهاز", "الموافقة على التكلفة والموعد", "تقرير الإصلاح والتسليم"].map(s => <span key={s} className="rounded-control bg-white/10 p-3 text-sm font-semibold">{s}</span>)}</div>
    </header>
    <section className="max-w-2xl space-y-4 rounded-card border border-line bg-surface p-5">
      <h2 className="text-lg font-bold">سجّل جهاز للصيانة</h2>
      <p className="text-sm text-ink-muted">سجّل بيانات الجهاز قبل تسليمه للمحل. المحل هيأكد الاستلام ويقدم التشخيص والسعر وميعاد الجاهزية. تقدر تتابع من حسابك وتطلب توصيله بعد الصيانة.</p>
      {session?.user.role === "CUSTOMER" ? <RepairRequestForm shopId={shop.id} /> : session ? <p>طلب الصيانة متاح بحساب عميل.</p> : <Link className="lc-btn inline-block" href={"/login?next=" + encodeURIComponent("/shops/" + shop.id + "/repair")}>سجّل دخولك لطلب الصيانة</Link>}
      <Link className="block text-sm font-semibold text-accent-deep" href="/account/repairs">تابع أجهزة الصيانة بتاعتك</Link>
    </section>
  </div></SiteShell>;
}
