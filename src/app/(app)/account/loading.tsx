import { DashboardLoading } from "@/components/loading/public-loading";
import { SkeletonList, SkeletonPageHeader, SkeletonStats } from "@/components/ui/skeleton";

/** Covers every page of this area that has no skeleton of its own; the menu stays on screen. */
export default function Loading() {
  return (
    <DashboardLoading>
      <SkeletonPageHeader />
      <SkeletonStats />
      <SkeletonList rows={5} />
    </DashboardLoading>
  );
}
