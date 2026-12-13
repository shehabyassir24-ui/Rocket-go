import { PublicLoading } from "@/components/loading/public-loading";
import { Skeleton, SkeletonProductGrid } from "@/components/ui/skeleton";

/** Home and any storefront page without its own skeleton: banner, categories, then shop cards. */
export default function Loading() {
  return (
    <PublicLoading>
      <div className="grid items-center gap-6 rounded-sheet border border-line bg-surface p-6 sm:p-8 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-32 rounded-full" />
          <Skeleton className="h-10 w-full max-w-md" />
          <Skeleton className="h-10 w-3/4 max-w-sm" />
          <Skeleton className="h-4 w-2/3" />
          <div className="mt-2 flex gap-3">
            <Skeleton className="h-12 w-36 rounded-full" />
            <Skeleton className="h-12 w-28 rounded-full" />
          </div>
        </div>
        <Skeleton className="hidden aspect-[4/3] w-full rounded-card lg:block" />
      </div>
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="flex shrink-0 flex-col items-center gap-2">
            <Skeleton className="size-16 rounded-full" />
            <Skeleton className="h-3 w-14" />
          </div>
        ))}
      </div>
      <Skeleton className="h-7 w-40" />
      <SkeletonProductGrid count={8} />
    </PublicLoading>
  );
}
