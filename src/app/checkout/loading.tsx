import { PublicLoading } from "@/components/loading/public-loading";
import { SkeletonDetail, SkeletonPageHeader } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PublicLoading>
      <SkeletonPageHeader action={false} />
      <SkeletonDetail />
    </PublicLoading>
  );
}
