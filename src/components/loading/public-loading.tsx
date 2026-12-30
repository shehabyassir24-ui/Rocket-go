import type { ReactNode } from "react";
import { PublicBottomNav } from "@/components/layout/public-bottom-nav";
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
      <header className="rk-store-header sticky top-0 z-30 border-b border-line/80 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-page flex-wrap items-center gap-x-2 gap-y-2 px-3 py-2.5 sm:gap-x-4 sm:px-6 sm:py-3">
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Logo size={34} className="size-7 sm:size-[34px]" />
            <Wordmark className="text-lg text-ink sm:text-[1.35rem]" />
          </div>
          <Skeleton className="hidden h-11 flex-1 rounded-full lg:block" />
          <div className="ms-auto flex items-center gap-2">
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="size-10 rounded-full" />
            <Skeleton className="hidden h-10 w-24 rounded-full sm:block" />
          </div>
          <Skeleton className="h-11 basis-full rounded-full lg:hidden" />
        </div>
      </header>
      <SkeletonRegion className="mx-auto flex w-full max-w-page flex-1 flex-col gap-6 px-4 pb-24 pt-5 sm:px-6 lg:pb-10">{children}</SkeletonRegion>
      <PublicBottomNav />
    </div>
  );
}

/** Inside a dashboard (the shell and menu are already on screen): only the content area loads. */
export function DashboardLoading({ children }: { children: ReactNode }) {
  return <SkeletonRegion className="flex flex-col gap-6">{children}</SkeletonRegion>;
}
