/** Only same-origin page/query changes count as a navigation. Anchors, mail,
 * files, external URLs and same-page links must never trigger the progress UI. */
export function navigationTarget(current: string, href: string): string | null {
  try {
    const from = new URL(current);
    const to = new URL(href, from);
    if (!/^https?:$/.test(to.protocol) || to.origin !== from.origin || to.username || to.password) return null;
    const key = to.pathname + to.search;
    if (key === from.pathname + from.search) return null;
    if (/^\/(?:api|_next|brand|icons|local\/media)(?:\/|$)/.test(to.pathname)) return null;
    return key;
  } catch { return null; }
}
