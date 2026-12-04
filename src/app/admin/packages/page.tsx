import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { loadPackageAdmin } from "@/features/admin/data";
import { MembershipPlansAdminPanel, PackagesAdminPanel } from "@/features/admin/panels";
import { listAllMembershipPlans } from "@/server/memberships/service";
import { ResultState } from "@/features/shared/result-state";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/server/auth/guards";

export const metadata: Metadata = { title: "الباقات والأسعار" };

export default async function Page() {
  const { user } = await requirePermission("settings.view");
  const [result, memberships] = await Promise.all([loadPackageAdmin(user), listAllMembershipPlans(user).catch(() => [])]);
  const canEdit = hasPermission(user, "settings.manage");
  return (
    <>
      <PageHeader title="الاشتراكات والأسعار" description="اشتراكات المحلات الشهرية، وباقات شحن رصيد التجار." />
      <div className="flex flex-col gap-8">
        <MembershipPlansAdminPanel rows={memberships.map((m) => ({ code: m.code, name: m.nameAr, priceCents: m.priceCents, tier: m.tier, isActive: m.isActive, durationDays: m.durationDays }))} canEdit={canEdit} />
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">باقات شحن الرصيد</h2>
          {result.status === "ready" ? <PackagesAdminPanel rows={result.data.filter((p) => p.audience === "MERCHANT")} canEdit={canEdit} /> : <ResultState result={result} />}
        </section>
      </div>
    </>
  );
}
