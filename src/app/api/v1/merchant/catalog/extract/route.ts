import type { NextRequest } from "next/server";
import { apiError, apiOk, checkOrigin, currentActor, mapThrown } from "@/server/api/http";
import { consumeStrictRateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { requireOwnApprovedMerchant } from "@/server/catalog/products";
import { aiConfigured, extractCatalog, MAX_SCAN_FILE, scanMime } from "@/server/catalog/extract";

export const maxDuration = 60;
export async function POST(request: NextRequest) {
  const bad = checkOrigin(request);
  if (bad) return bad;
  const actor = await currentActor();
  if (!actor || actor.role !== "MERCHANT") return apiError(403, "FORBIDDEN");
  try {
    await requireOwnApprovedMerchant(actor, db);
    if (!aiConfigured()) return apiError(503, "AI_NOT_CONFIGURED", "استخراج الصور وPDF يحتاج تفعيل مزود الذكاء الاصطناعي.");
    if (!(request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) return apiError(415, "UNSUPPORTED_MEDIA_TYPE");
    if (Number(request.headers.get("content-length") ?? 0) > MAX_SCAN_FILE + 65536) return apiError(413, "BODY_TOO_LARGE");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size > MAX_SCAN_FILE || file.size === 0 || form.get("consent") !== "yes") return apiError(422, "INVALID_FILE");
    const data = Buffer.from(await file.arrayBuffer());
    const mime = scanMime(data);
    if (!mime || mime !== file.type) return apiError(415, "INVALID_FILE");
    if (!await consumeStrictRateLimit("catalog:ai:" + actor.id, 10, 86400) || !await consumeStrictRateLimit("catalog:ai:global", 50, 86400)) return apiError(429, "RATE_LIMITED");
    try { return apiOk({ rows: await extractCatalog(data, mime) }); }
    catch { return apiError(502, "EXTRACTION_FAILED", "تعذر قراءة الملف بالكامل. حاول بصورة أو صفحة أوضح."); }
  } catch (e) { return mapThrown(e); }
}
