import { PublicLoading } from "@/components/loading/public-loading";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PublicLoading>
      <Skeleton className="h-9 w-64" />
      <div className="flex max-w-3xl flex-col gap-8">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3">
            <Skeleton className="h-5 w-48" />
            <SkeletonText lines={4} />
          </div>
        ))}
      </div>
    </PublicLoading>
  );
}
