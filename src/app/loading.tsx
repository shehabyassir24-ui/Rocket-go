import { PublicLoading } from "@/components/loading/public-loading";
import { Skeleton, SkeletonCards } from "@/components/ui/skeleton";

/** Small, layout-matched fallback for public routes. Avoid dozens of simultaneous animated placeholders. */
export default function Loading() {
  return (
    <PublicLoading>
      <div className="flex items-center justify-between gap-4 rounded-card border border-line bg-surface p-5 sm:p-8">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Skeleton className="h-4 w-32 max-w-full" />
          <Skeleton className="h-7 w-40 max-w-full sm:h-10 sm:w-72" />
          <Skeleton className="h-7 w-36 max-w-full sm:h-10 sm:w-64" />
        </div>
        <Skeleton className="h-24 w-[35%] max-w-56 shrink-0 rounded-card sm:h-36" />
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex flex-col items-center gap-2 rounded-card border border-line bg-surface p-4">
            <Skeleton className="size-11 rounded-2xl" />
            <Skeleton className="h-4 w-16 max-w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-20 w-full rounded-card" />
      <div className="grid grid-cols-2 gap-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
      <Skeleton className="h-16 w-full rounded-card" />
      <Skeleton className="h-6 w-36" />
      <SkeletonCards count={3} />
    </PublicLoading>
  );
}
