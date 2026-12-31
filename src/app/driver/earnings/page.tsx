import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { formatEgp } from "@/lib/money";
import { requireRole } from "@/server/auth/guards";
import { myDeliveryEarnings } from "@/server/delivery-finance/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "أرباحي وتسوياتي" };

export default async function Page() {
  const { user } = await requireRole("DRIVER");
  const data = await myDeliveryEarnings(user);
  const fee = data.collected._sum.feeExpectedCents ?? 0;
  const share = data.collected._sum.rocketShareCents ?? 0;
  return <div className="grid gap-4">
    <PageHeader title="أرباحي وتسوياتي" description="كشف حصتك من الطلبات المؤهلة اللي سلّمتها وحصّلت رسومها." />
    <div className="grid grid-cols-2 gap-3">
      {[
        ["رسوم محصّلة", fee], ["حصتك من التوصيل", fee-share], ["مستحق لروكيت", data.open._sum.rocketShareCents ?? 0], ["تم تسديده لروكيت", data.paid._sum.rocketShareCents ?? 0],
      ].map(([label, value]) => <div className="rounded-card border border-line bg-surface p-4" key={label}><p className="text-sm text-ink-muted">{label}</p><p className="num mt-2 text-xl font-bold">{formatEgp(Number(value))}</p></div>)}
    </div>
    <p className="rounded-card border border-line bg-surface-muted p-4 text-sm">الطلبات المؤهلة المحصّلة: {data.collected._count} · حالات للمراجعة: {data.reviews}. لا يشمل التوصيلات القديمة أو المشاوير المباشرة أو المكافآت. راجع الإدارة للحالات الاستثنائية.</p>
    <Link href="/driver/history" className="lc-btn">تفاصيل سجل التوصيل</Link>
  </div>;
}
