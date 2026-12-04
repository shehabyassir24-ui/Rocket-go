import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { loadStars } from "@/features/customer/data";
import { ResultState } from "@/features/shared/result-state";
import { StarsView } from "@/features/shared/shared-views";
import { requireRole } from "@/server/auth/guards";

export const metadata: Metadata = { title: "نقاطي" };

export default async function StarsPage() {
  const { user } = await requireRole("CUSTOMER");
  const result = await loadStars(user);
  return (
    <>
      <PageHeader title="نقاطي" description="نقاطك وسجل كل نقطة كسبتها أو استخدمتها." />
      {result.status === "ready" ? <StarsView data={result.data} points /> : <ResultState result={result} />}
    </>
  );
}
