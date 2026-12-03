import { Icon } from "@/components/ui/icon";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Five stars, filled to the rounded rating. The number is read out; the stars are decorative. */
export function Stars({ value, className, size = "size-4" }: { value: number; className?: string; size?: string }) {
  const full = Math.round(value);
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${formatNumber(value)} من 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" className={cn(size, i <= full ? "fill-accent text-accent" : "fill-line text-line-strong")} />
      ))}
    </span>
  );
}

/** Compact "★ 4.8 (12)" badge for cards. Nothing when the shop has no reviews yet. */
export function RatingPill({ rating, className }: { rating?: { average: number; count: number } | null; className?: string }) {
  if (!rating || rating.count === 0) return <span className={cn("text-xs font-semibold text-ink-faint", className)}>جديد</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-bold text-ink", className)}>
      <Icon name="star" className="size-3.5 fill-accent text-accent" />
      <span className="num">{formatNumber(rating.average)}</span>
      <span className="num font-normal text-ink-faint">({formatNumber(rating.count)})</span>
    </span>
  );
}
