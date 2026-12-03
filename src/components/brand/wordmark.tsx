import { cn } from "@/lib/cn";

/**
 * The "Rocket" wordmark: heavy italic Latin type. Text colour comes from the surroundings (or className).
 * With `tagline`, the "Deliver Everything" line sits under it between two orange dashes, as on the brand board.
 */
export function Wordmark({ className, tagline = false, taglineClassName }: { className?: string; tagline?: boolean; taglineClassName?: string }) {
  if (!tagline) {
    return <span dir="ltr" className={cn("font-latin font-extrabold italic tracking-tight", className)}>Rocket</span>;
  }
  return (
    <span dir="ltr" className={cn("inline-flex flex-col items-center font-latin leading-none", className)}>
      <span className="font-extrabold italic tracking-tight">Rocket</span>
      <span className={cn("mt-1 flex items-center gap-1.5 text-[0.32em] font-medium italic tracking-wide opacity-80", taglineClassName)}>
        <span className="h-px w-3 bg-accent" />
        Deliver Everything
        <span className="h-px w-3 bg-accent" />
      </span>
    </span>
  );
}
