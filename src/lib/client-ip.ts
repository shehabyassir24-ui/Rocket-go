import "server-only";
import { headers } from "next/headers";
import { getEnv } from "@/lib/env";

/**
 * The caller's IP, or "unknown" when it cannot be trusted.
 * - On Vercel the platform overwrites X-Vercel-Forwarded-For / X-Real-IP / X-Forwarded-For with the real client address, so they are safe to read
 *   (VERCEL=1 is set by the platform itself, never by a request).
 * - Elsewhere only when TRUST_PROXY is on (a proxy we control overwrites X-Forwarded-For); otherwise the header is
 *   attacker-controlled, so we return "unknown" and rely on per-account limits.
 */
export function pickClientIp(get: (name: string) => string | null, onVercel: boolean, trustProxy: boolean): string {
  if (!onVercel && !trustProxy) return "unknown";
  const raw = (onVercel ? (get("x-vercel-forwarded-for") ?? get("x-real-ip")) : null)?.split(",")[0] ?? get("x-forwarded-for")?.split(",")[0] ?? null;
  const ip = raw?.trim();
  return ip && ip.length <= 64 && /^[0-9a-fA-F:.]+$/.test(ip) ? ip : "unknown";
}

export async function getClientIp(): Promise<string> {
  const h = await headers();
  return pickClientIp((name) => h.get(name), process.env.VERCEL === "1", getEnv().TRUST_PROXY);
}
