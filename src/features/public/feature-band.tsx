import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/lib/cn";

type Props = {
  id: string;
  tag: string;
  title: string;
  accent: string;
  text: string;
  bullets?: readonly string[];
  cta: string;
  href: string;
  /** Decorative illustration (see visuals.tsx). */
  visual: ReactNode;
  note?: string;
  /** Put the illustration on the reading-start side instead of the end side (alternates the rhythm down the page). */
  flip?: boolean;
};

/** Storytelling band: live text on a white card, an illustration on an ink panel. On phones the illustration sits on top. */
export function FeatureBand({ id, tag, title, accent, text, bullets, cta, href, visual, note, flip }: Props) {
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-sheet border border-line bg-surface shadow-card">
      <div className="grid items-stretch md:grid-cols-2">
        <div className="flex flex-col justify-center gap-5 p-6 sm:p-10 lg:p-14">
          <span className="w-fit rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-accent-deep">{tag}</span>
          <h2 id={id} className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            {title} <span className="text-accent">{accent}</span>
          </h2>
          <p className="text-base leading-relaxed text-ink-muted">{text}</p>
          {bullets ? (
            <ul className="grid gap-2.5 text-sm text-ink">
              {bullets.map((t) => (
                <li key={t} className="flex items-center gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-ink"><Icon name="check" className="size-3" /></span>
                  {t}
                </li>
              ))}
            </ul>
          ) : null}
          <LinkButton href={href} className="w-fit gap-2 rounded-full">
            {cta}
            <Icon name="arrowLeft" className="size-4" />
          </LinkButton>
          {note ? <p className="text-xs text-ink-faint">{note}</p> : null}
        </div>
        <div className={cn("dot-grid-light relative flex items-center justify-center overflow-hidden bg-navy-900 px-6", flip ? "order-first" : "order-first md:order-none")}>
          <span aria-hidden="true" className="absolute -bottom-24 start-1/2 size-72 -translate-x-1/2 rounded-full bg-accent/20 blur-3xl" />
          <div className="relative flex w-full justify-center">{visual}</div>
        </div>
      </div>
    </section>
  );
}
