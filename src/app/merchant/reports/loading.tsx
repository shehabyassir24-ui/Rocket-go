import { DashboardLoading } from "@/components/loading/public-loading";
import { Skeleton, SkeletonList, SkeletonPageHeader, SkeletonStats } from "@/components/ui/skeleton";

const BARS = ["h-[40%]", "h-[65%]", "h-[50%]", "h-[80%]", "h-[55%]", "h-[90%]", "h-[70%]", "h-[45%]", "h-[75%]", "h-[60%]", "h-[85%]", "h-[50%]"];

export default function Loading() {
  return (
    <DashboardLoading>
      <SkeletonPageHeader />
      <SkeletonStats />
      <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
        <Skeleton className="h-5 w-40" />
        <div className="flex h-48 items-end gap-2">
          {BARS.map((h, i) => (
            <Skeleton key={i} className={`flex-1 rounded-b-none ${h}`} />
          ))}
        </div>
      </div>
      <SkeletonList rows={3} />
    </DashboardLoading>
  );
}
