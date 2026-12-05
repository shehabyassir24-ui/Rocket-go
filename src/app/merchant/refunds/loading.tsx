import { DashboardLoading } from "@/components/loading/public-loading";
import { Skeleton, SkeletonList, SkeletonPageHeader } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <DashboardLoading>
      <SkeletonPageHeader action={false} />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10 w-28 shrink-0 rounded-full" />)}
      </div>
      <SkeletonList rows={6} />
    </DashboardLoading>
  );
}
