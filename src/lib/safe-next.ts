/**
 * A "come back here after signing in" path, accepted only if it is a plain path on this site: starts with one "/",
 * no scheme or host (so "//evil.com", "/\\evil.com" and "https://..." are refused), and not an auth page itself.
 * Anything else returns null and the caller uses the account's home page.
 */
export function safeNext(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 300) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || raw.includes("://")) return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  const path = raw.split(/[?#]/)[0] ?? raw;
  if (/^\/(login|register|verify|forgot-password|reset-password|api)(\/|$)/.test(path)) return null;
  return raw;
}
