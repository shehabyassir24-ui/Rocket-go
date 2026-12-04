import { cn } from "@/lib/cn";

interface LogoProps {
  size?: number;
  className?: string;
  priority?: boolean;
}

/**
 * Rocket mark (vector). Decorative when next to the wordmark, so alt is empty by default.
 * A plain <img>, not next/image: the SVG needs no optimisation, and next/image always writes an inline
 * style="color:transparent" attribute, which the production Content-Security-Policy blocks.
 */
export function Logo({ size = 96, className, priority = false }: LogoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/rocket-mark.svg"
      alt=""
      width={size}
      height={size}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={cn("rounded-[22%]", className)}
    />
  );
}
