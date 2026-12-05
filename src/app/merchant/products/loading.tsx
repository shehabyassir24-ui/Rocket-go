import { DashboardLoading } from "@/components/loading/public-loading";
import { SkeletonPageHeader, SkeletonProductGrid } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <DashboardLoading>
      <SkeletonPageHeader />
      <SkeletonProductGrid count={8} />
    </DashboardLoading>
  );
}
