import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { loadMerchantPackages } from "@/features/merchant/data";
import { membershipPurchaseAction } from "@/features/merchant/membership-actions";
import { purchasePlanAction } from "@/features/shared/actions";
import { PackagesView } from "@/features/shared/packages-view";
import { ResultState } from "@/features/shared/result-state";
import { StarsView } from "@/features/shared/shared-views";
import { formatNumber } from "@/lib/format";
import { requireRole } from "@/server/auth/guards";

export const metadata: Metadata = { title: "الاشتراك والرصيد" };

export default async function MerchantPackagesPage() {
  const { user } = await requireRole("MERCHANT");
  const result = await loadMerchantPackages(user);
  if (result.status !== "ready") {
    return (
      <>
        <PageHeader title="الاشتراك والرصيد" />
        <ResultState result={result} />
      </>
    );
  }
  const { membership, offers, feePerOrder } = result.data;
  return (
    <>
      <PageHeader title="الاشتراك والرصيد" description="اشتراك محلك الشهري، والرصيد اللي بتتخصم منه رسوم الطلبات." />
      <div className="flex flex-col gap-10">
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">اشتراك المحل</h2>
          <p className="text-sm text-ink-muted">محلك بيظهر للعملاء ويستقبل طلبات طول ما الاشتراك شغال. من غير أي عمولة على مبيعاتك.</p>
          {membership.freeTrialEndsAt ? <p className="rounded-control border border-brand/30 bg-brand-soft p-3 text-sm font-semibold">الشهر المجاني فعّال لحد {new Date(membership.freeTrialEndsAt).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" })}. اشتراك ورسوم الطلبات: صفر جنيه، بدون حد أدنى للرصيد.</p> : null}
          <PackagesView
            options={membership.options}
            current={membership.current}
            instructions={membership.instructions}
            purchaseAction={membershipPurchaseAction}
            note="الاشتراك بيتفعّل بعد ما الإدارة تأكد التحويل، والمدة الباقية من اشتراكك الحالي بتتضاف."
            extra={
              <p className="text-sm">
                العروض المجانية الشهر ده: <strong className="num">{formatNumber(offers.freeLeft)}</strong> من <strong className="num">{formatNumber(offers.freePerMonth)}</strong>
                {offers.extraPrice > 0 ? <span className="text-ink-muted"> · العرض الزيادة بـ <span className="num">{formatNumber(offers.extraPrice)}</span> جنيه من رصيدك</span> : null}
              </p>
            }
          />
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">الرصيد</h2>
          <p className="text-sm text-ink-muted">
            {membership.freeTrialEndsAt ? "بعد انتهاء الشهر المجاني: " : ""}رسوم كل طلب <strong className="num">{formatNumber(feePerOrder)}</strong> جنيه بتتخصم من رصيدك لما توافق على الطلب، وبترجع لو اتلغى. لما عميل يستخدم نقاطه على طلب عندك، قيمة الخصم بترجعلك رصيد بعد التسليم.
          </p>
          <StarsView data={result.data.stars} caption="رصيدك (1 = 1 جنيه)" />
          <PackagesView options={result.data.options} current={result.data.current} instructions={result.data.instructions} purchaseAction={purchasePlanAction} />
        </section>
      </div>
    </>
  );
}
