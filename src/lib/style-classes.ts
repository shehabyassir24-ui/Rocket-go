/**
 * Class names for values computed at render time. The production Content-Security-Policy blocks inline style=""
 * attributes, so instead of `style={{ width: "37%" }}` use `widthPct(37)`. The classes are generated (and safelisted)
 * by the plugin in tailwind.config.ts.
 */

function pct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(100, Math.max(0, value)));
}

/** `width: n%`, rounded to a whole percent and clamped to 0..100. */
export function widthPct(value: number): string {
  return `w-pct-${pct(value)}`;
}

/** `height: n%`, rounded to a whole percent and clamped to 0..100. */
export function heightPct(value: number): string {
  return `h-pct-${pct(value)}`;
}

/** `animation-delay` for item `index` of a staggered list: index × 40ms, capped at 600ms. */
export function staggerDelay(index: number): string {
  const step = Math.min(15, Math.max(0, Math.floor(index)));
  return `anim-delay-${step * 40}`;
}
