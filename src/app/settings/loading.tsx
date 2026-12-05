import { PublicLoading } from "@/components/loading/public-loading";
import { SkeletonForm, SkeletonPageHeader } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PublicLoading>
      <SkeletonPageHeader action={false} />
      <SkeletonForm fields={4} />
    </PublicLoading>
  );
}
