import { type NextRequest } from "next/server";
import { consumeStrictRateLimit } from "@/lib/rate-limit";
import { VIDEO_MAX_BYTES, VIDEO_UPLOADS_PER_DAY } from "@/lib/uploads/video-policy";
import { apiError, apiOk, checkOrigin, currentActor, mapThrown } from "@/server/api/http";
import { removeProductVideo, uploadProductVideo, videoStorageEnabled } from "@/server/catalog/product-videos";
import { serveProductVideo } from "@/server/uploads/video-response";

type Context = { params: Promise<{ id: string }> };
const status = { FILE_TOO_LARGE: 413, INVALID_FILE: 415, CONFLICT: 409 } as const;
async function read(request: NextRequest, context: Context, head = false) {
  try {
    const actor = await currentActor(); if (!actor || actor.role !== "MERCHANT") return apiError(403, "FORBIDDEN");
    return await serveProductVideo(request, (await context.params).id, actor, head);
  } catch (e) { return mapThrown(e); }
}
export async function GET(request: NextRequest, context: Context) { return read(request, context); }
export async function HEAD(request: NextRequest, context: Context) { return read(request, context, true); }
export async function POST(request: NextRequest, context: Context) {
  try {
    const bad = checkOrigin(request); if (bad) return bad;
    const actor = await currentActor(); if (!actor) return apiError(401, "UNAUTHENTICATED"); if (actor.role !== "MERCHANT") return apiError(403, "FORBIDDEN");
    if (!videoStorageEnabled()) return apiError(503, "STORAGE_UNAVAILABLE");
    // Raw compressed media (no multipart overhead). Bound body even when Content-Length is absent/forged.
    const length = Number(request.headers.get("content-length") ?? "0"); if (!Number.isSafeInteger(length) || length > VIDEO_MAX_BYTES || length < 0) return apiError(413, "FILE_TOO_LARGE");
    if (!await consumeStrictRateLimit(`product:video:${actor.id}`, VIDEO_UPLOADS_PER_DAY, 86400)) return apiError(429, "RATE_LIMITED");
    if (!request.body) return apiError(422, "VALIDATION_FAILED");
    const reader = request.body.getReader(); const parts: Uint8Array[] = []; let total = 0;
    try { for (;;) { const part = await reader.read(); if (part.done) break; total += part.value.length; if (total > VIDEO_MAX_BYTES) { await reader.cancel().catch(() => {}); return apiError(413, "FILE_TOO_LARGE"); } parts.push(part.value); } } finally { reader.releaseLock(); }
    const result = await uploadProductVideo(actor, (await context.params).id, Buffer.concat(parts, total));
    return result.ok ? apiOk(result, 201) : apiError(status[result.error], result.error);
  } catch (e) { return mapThrown(e); }
}
export async function DELETE(request: NextRequest, context: Context) {
  try {
    const bad = checkOrigin(request); if (bad) return bad;
    const actor = await currentActor(); if (!actor) return apiError(401, "UNAUTHENTICATED"); if (actor.role !== "MERCHANT") return apiError(403, "FORBIDDEN");
    return await removeProductVideo(actor, (await context.params).id) ? apiOk({ ok: true }) : apiError(409, "CONFLICT");
  } catch (e) { return mapThrown(e); }
}
