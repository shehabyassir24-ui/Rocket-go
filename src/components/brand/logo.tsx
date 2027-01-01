import { BRAND_ASSETS } from "./brand-assets";
import { cn } from "@/lib/cn";

interface LogoProps {
  size?: number;
  className?: string;
  priority?: boolean;
}

/** The tiny local vector needs no image optimizer or client-side image runtime.
 * Fixed dimensions reserve space from the first paint. */
export function Logo({ size = 96, className, priority = false }: LogoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={BRAND_ASSETS.logo}
      alt=""
      width={size}
      height={size}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className={cn("rounded-[22%]", className)}
    />
  );
}
