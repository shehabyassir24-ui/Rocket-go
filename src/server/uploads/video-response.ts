import "server-only";
import { NextResponse } from "next/server";
import { parseVideoRange } from "@/lib/uploads/video-range";
import { apiError } from "@/server/api/http";
import { productVideoBytes, productVideoMetadata } from "@/server/catalog/product-videos";
import { VIDEO_READS_PER_DAY } from "@/lib/uploads/video-policy";
import { consumeRateLimit, consumeStrictRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import type { Actor } from "@/lib/auth/permissions";

export async function serveProductVideo(request: Request, id: string, actor?: Actor, head = false) {
  const meta = await productVideoMetadata(id, actor);
  if (!meta) return apiError(404, "NOT_FOUND");
  // No CDN/long-lived cache: owner removals and suspension must stop new access immediately.
  const headers = { "Content-Type": meta.contentType, "Cache-Control": actor ? "private, no-store" : "private, no-cache, must-revalidate", "Accept-Ranges": "bytes", ETag: meta.etag, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" };
  const rangeHeader = request.headers.get("range");
  const ifRange = request.headers.get("if-range");
  const range = parseVideoRange(ifRange && ifRange !== meta.etag ? null : rangeHeader, meta.size);
  if (range === "invalid") return new NextResponse(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${meta.size}`, "Cache-Control": "no-store" } });
  if (request.headers.get("if-none-match")?.split(",").map(s => s.trim()).some(s => s === meta.etag || s === `W/${meta.etag}` || s === "*")) return new NextResponse(null, { status: 304, headers });
  const common = range ? { ...headers, "Content-Range": `bytes ${range.start}-${range.end}/${meta.size}`, "Content-Length": String(range.end - range.start + 1) } : { ...headers, "Content-Length": String(meta.size) };
  if (head) return new NextResponse(null, { status: range ? 206 : 200, headers: common });
  if (!await consumeRateLimit(`video:read:${actor?.id ?? await getClientIp()}`, 120, 60)) return apiError(429, "RATE_LIMITED");
  if (!await consumeStrictRateLimit("product:video:global:read", VIDEO_READS_PER_DAY, 86400)) return apiError(429, "VIDEO_TRAFFIC_LIMIT");
  const bytes = await productVideoBytes(meta.key, meta.size); if (!bytes) return apiError(404, "NOT_FOUND");
  return new NextResponse(Buffer.from(range ? bytes.subarray(range.start, range.end + 1) : bytes), { status: range ? 206 : 200, headers: common });
}
