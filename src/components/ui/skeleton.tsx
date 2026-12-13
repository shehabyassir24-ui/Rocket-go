import { cn } from "@/lib/cn";

/** One loading placeholder block with a soft shimmer (still for people who ask for reduced motion). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton-shimmer relative overflow-hidden rounded-control bg-line/70", className)} />;
}

/** Announces "loading" once to screen readers; everything inside is decorative. */
export function SkeletonRegion({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">جاري التحميل…</span>
      {children}
    </div>
  );
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  const widths = ["w-full", "w-11/12", "w-4/5", "w-2/3", "w-3/4"];
  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn("h-3.5", i === lines - 1 ? "w-1/2" : widths[i % widths.length])} />
      ))}
    </div>
  );
}

/** Page title, one line under it, and an action button on the side. */
export function SkeletonPageHeader({ action = true }: { action?: boolean }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-8 w-48 sm:w-64" />
        <Skeleton className="h-4 w-64 sm:w-80" />
      </div>
      {action ? <Skeleton className="h-11 w-32" /> : null}
    </div>
  );
}

export function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/** Number tiles at the top of a dashboard. */
export function SkeletonStats({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="size-9 rounded-full" />
          </div>
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-3 w-16" />
        </div>
      ))}
    </div>
  );
}

/** Product or shop cards: picture on top, name, price/details, button. */
export function SkeletonProductGrid({ count = 8, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4", className)}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <div className="flex flex-col gap-2.5 p-3 sm:p-4">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
            <div className="mt-1 flex items-center justify-between">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="size-9 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Rows like orders, notifications or requests: a round picture, two lines, something at the end. */
export function SkeletonList({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-surface", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 p-4">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className={cn("h-4", i % 2 ? "w-1/2" : "w-2/3")} />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-7 w-20 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Admin-style table: filter bar, header row, body rows. On phones it reads as stacked rows. */
// Fixed class names (no inline styles: the production CSP refuses style attributes in streamed HTML).
const GRID_COLS = { 3: "sm:grid-cols-3", 4: "sm:grid-cols-4", 5: "sm:grid-cols-5", 6: "sm:grid-cols-6" } as const;

export function SkeletonTable({ rows = 8, columns = 5 }: { rows?: number; columns?: keyof typeof GRID_COLS }) {
  const cols = GRID_COLS[columns];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-11 w-full sm:w-72" />
        <Skeleton className="h-11 w-28" />
        <Skeleton className="h-11 w-28" />
      </div>
      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <div className={cn("hidden gap-4 border-b border-line bg-surface-muted px-4 py-3 sm:grid", cols)}>
          {Array.from({ length: columns }, (_, i) => <Skeleton key={i} className="h-3.5 w-2/3" />)}
        </div>
        <div className="divide-y divide-line">
          {Array.from({ length: rows }, (_, r) => (
            <div key={r} className={cn("grid grid-cols-2 gap-4 px-4 py-4", cols)}>
              {Array.from({ length: columns }, (_, c) => (
                <Skeleton key={c} className={cn("h-4", c === 0 ? "w-4/5" : c % 2 ? "w-1/2" : "w-2/3", c > 1 && "hidden sm:block")} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A details page: main card with sections, and a side summary. */
export function SkeletonDetail() {
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
          <Skeleton className="h-2.5 w-full rounded-full" />
          <SkeletonText lines={3} />
        </div>
        <SkeletonList rows={3} />
      </div>
      <div className="flex flex-col gap-3 self-start rounded-card border border-line bg-surface p-5">
        <Skeleton className="h-5 w-28" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex justify-between">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3.5 w-14" />
          </div>
        ))}
        <Skeleton className="mt-2 h-12 w-full" />
      </div>
    </div>
  );
}

/** A form: labelled fields and a submit button. */
export function SkeletonForm({ fields = 4 }: { fields?: number }) {
  return (
    <div className="flex max-w-2xl flex-col gap-5 rounded-card border border-line bg-surface p-5">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-11 w-full" />
        </div>
      ))}
      <Skeleton className="h-11 w-36" />
    </div>
  );
}
