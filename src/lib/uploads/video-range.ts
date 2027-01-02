export type VideoRange = { start: number; end: number } | null | "invalid";
/** RFC 9110 single byte ranges only. Reject multipart/unsafe ranges before touching storage. */
export function parseVideoRange(header: string | null, size: number): VideoRange {
  if (header === null) return null;
  if (!Number.isSafeInteger(size) || size < 1 || header.length > 80) return "invalid";
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return "invalid";
  const a = match[1] ? Number(match[1]) : null, b = match[2] ? Number(match[2]) : null;
  if ((a !== null && !Number.isSafeInteger(a)) || (b !== null && !Number.isSafeInteger(b))) return "invalid";
  if (a === null) return b && b > 0 ? { start: Math.max(0, size - b), end: size - 1 } : "invalid";
  if (a >= size || (b !== null && b < a)) return "invalid";
  return { start: a, end: Math.min(size - 1, b ?? size - 1) };
}
