import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { loadMerchantOffers } from "@/features/merchant/data";
import { MerchantOffersPanel } from "@/features/merchant/offers-panel";
import { ResultState } from "@/features/shared/result-state";
import { requireRole } from "@/server/auth/guards";
import Link from "next/link";
import { Notice } from "@/components/ui/states";
import { formatNumber } from "@/lib/format";
import { getMyOfferAllowance } from "@/server/offers/service";

export const metadata: Metadata = { title: "العروض" };

export default async function MerchantOffersPage() {
  const { user } = await requireRole("MERCHANT");
  const [result, allowance] = await Promise.all([loadMerchantOffers(user), getMyOfferAllowance(user).catch(() => null)]);
  return (
    <>
      <PageHeader title="العروض" description="انشر عروض لمدة ٢٤ ساعة أو أكتر، وتابع عروضك المجانية وسجل العروض." />
      {allowance ? (
        <Notice tone={allowance.plan ? "info" : "warning"}>
          {allowance.plan
            ? <>باقي لك <strong className="num">{formatNumber(allowance.freeLeft)}</strong> من <strong className="num">{formatNumber(allowance.freePerMonth)}</strong> عروض مجانية الشهر ده.{allowance.extraPrice > 0 ? <> بعدها العرض بـ <span className="num">{formatNumber(allowance.extraPrice)}</span> جنيه من رصيدك.</> : null} <Link href="/merchant/packages" className="font-semibold underline">الباقة المميزة فيها عروض أكتر</Link></>
            : <>اشتراك محلك مش شغال، فمش هتقدر تنشر عروض. <Link href="/merchant/packages" className="font-semibold underline">جدّد الاشتراك</Link></>}
        </Notice>
      ) : null}
      {result.status === "ready" ? <MerchantOffersPanel data={result.data} /> : <ResultState result={result} />}
    </>
  );
}
