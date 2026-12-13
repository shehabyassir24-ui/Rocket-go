import { PublicLoading } from "@/components/loading/public-loading";
import { SkeletonCards, SkeletonForm, SkeletonPageHeader } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PublicLoading>
      <SkeletonPageHeader action={false} />
      <SkeletonForm fields={2} />
      <SkeletonCards count={3} />
    </PublicLoading>
  );
}
