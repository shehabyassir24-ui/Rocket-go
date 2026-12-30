import type { ReactNode } from "react";

/** Opt into the shared, non-blocking viewport animation. No hydration or hidden state. */
export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  return <div data-reveal="" className={className}>{children}</div>;
}
