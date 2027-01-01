import { cn } from "@/lib/cn";
import { BRAND_ASSETS } from "./brand-assets";

/** Decorative SVGs are cached as a single image rather than dozens of inline DOM nodes. */
export function StaticScooter({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={BRAND_ASSETS.scooter} alt="" aria-hidden="true" width={420} height={300} decoding="async" fetchPriority={priority ? "high" : "auto"} className={cn("h-auto", className)} />
  );
}
export function StaticSkyline({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={BRAND_ASSETS.skyline} alt="" aria-hidden="true" width={800} height={160} decoding="async" fetchPriority={priority ? "high" : "auto"} className={cn("object-cover object-bottom", className)} />
  );
}
