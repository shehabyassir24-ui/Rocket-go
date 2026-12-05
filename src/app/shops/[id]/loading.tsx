import { PublicLoading } from "@/components/loading/public-loading";
import { Skeleton, SkeletonProductGrid } from "@/components/ui/skeleton";

/** A shop: cover with logo and name, category tabs, products, and the info side panel. */
export default function Loading() {
  return (
    <PublicLoading>
      <div className="flex flex-col gap-5 rounded-sheet border border-line bg-surface p-5 sm:p-6 md:flex-row md:items-center">
        <Skeleton className="size-24 shrink-0 rounded-card" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-8 w-24 rounded-full" />
            <Skeleton className="h-8 w-28 rounded-full" />
            <Skeleton className="h-8 w-20 rounded-full" />
          </div>
        </div>
      </div>
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-4">
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10 w-24 shrink-0 rounded-full" />)}
          </div>
          <SkeletonProductGrid count={6} className="lg:grid-cols-3" />
        </div>
        <div className="hidden flex-col gap-3 self-start rounded-card border border-line bg-surface p-5 lg:flex">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-4/5" />
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="mt-2 h-11 w-full" />
        </div>
      </div>
    </PublicLoading>
  );
}
