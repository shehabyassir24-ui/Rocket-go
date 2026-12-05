import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/wordmark";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";

/**
 * The storefront frame while a page loads: the real logo, placeholder search/cart/account, and the page's own skeleton.
 * Matches SiteFrame's header so nothing jumps when the page arrives.
 */
export function PublicLoading({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-background">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-page items-center gap-4 px-4 py-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <Logo size={34} />
            <Wordmark className="text-[1.35rem] text-ink" />
          </div>
          <Skeleton className="hidden h-11 flex-1 rounded-full md:block" />
          <div className="ms-auto flex items-center gap-2">
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="hidden h-10 w-24 rounded-full sm:block" />
          </div>
        </div>
      </header>
      <SkeletonRegion className="mx-auto flex w-full max-w-page flex-1 flex-col gap-6 px-4 py-8 sm:px-6">{children}</SkeletonRegion>
    </div>
  );
}

/** Inside a dashboard (the shell and menu are already on screen): only the content area loads. */
export function DashboardLoading({ children }: { children: ReactNode }) {
  return <SkeletonRegion className="flex flex-col gap-6">{children}</SkeletonRegion>;
}
