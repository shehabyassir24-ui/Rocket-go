import Image from "next/image";
import { cn } from "@/lib/cn";

interface LogoProps {
  size?: number;
  className?: string;
  priority?: boolean;
}

/** Rocket mark (vector). Decorative when next to the wordmark, so alt is empty by default. */
export function Logo({ size = 96, className, priority = false }: LogoProps) {
  return (
    <Image
      src="/brand/rocket-mark.svg"
      alt=""
      width={size}
      height={size}
      priority={priority}
      unoptimized
      className={cn("rounded-[22%]", className)}
    />
  );
}
