import { cn } from "@/lib/cn";

/** The "Rocket" wordmark: bold italic, gold R. Colour of "ocket" comes from the surrounding text colour (or className). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span dir="ltr" className={cn("font-latin font-extrabold italic tracking-tight", className)}>
      <span className="text-accent">R</span>ocket
    </span>
  );
}
