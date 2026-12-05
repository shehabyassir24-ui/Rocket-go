import { DashboardLoading } from "@/components/loading/public-loading";
import { SkeletonForm, SkeletonPageHeader } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <DashboardLoading>
      <SkeletonPageHeader action={false} />
      <SkeletonForm fields={5} />
    </DashboardLoading>
  );
}
