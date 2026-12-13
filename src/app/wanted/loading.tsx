import { PublicLoading } from "@/components/loading/public-loading";
import { SkeletonList, SkeletonPageHeader } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PublicLoading>
      <SkeletonPageHeader />
      <SkeletonList rows={6} />
    </PublicLoading>
  );
}
