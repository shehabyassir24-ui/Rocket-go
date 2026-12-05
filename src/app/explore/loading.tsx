import { PublicLoading } from "@/components/loading/public-loading";
import { Skeleton, SkeletonPageHeader, SkeletonProductGrid } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PublicLoading>
      <SkeletonPageHeader action={false} />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 w-24 shrink-0 rounded-full" />)}
      </div>
      <SkeletonProductGrid count={8} />
    </PublicLoading>
  );
}
