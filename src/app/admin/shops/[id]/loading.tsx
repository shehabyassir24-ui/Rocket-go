import { DashboardLoading } from "@/components/loading/public-loading";
import { Skeleton, SkeletonDetail } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <DashboardLoading>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-7 w-48" />
      </div>
      <SkeletonDetail />
    </DashboardLoading>
  );
}
