import { DashboardLoading } from "@/components/loading/public-loading";
import { SkeletonPageHeader, SkeletonTable } from "@/components/ui/skeleton";

/** Admin pages are mostly tables: header, filters, rows. The admin menu stays on screen. */
export default function Loading() {
  return (
    <DashboardLoading>
      <SkeletonPageHeader />
      <SkeletonTable rows={8} columns={5} />
    </DashboardLoading>
  );
}
