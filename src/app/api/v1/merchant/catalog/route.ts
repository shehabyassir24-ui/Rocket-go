import type { NextRequest } from "next/server";
import { apiError, apiOk, checkMutation, currentActor, mapThrown } from "@/server/api/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { listOwnProducts } from "@/server/catalog/products";
import { saveCatalogBatch } from "@/server/catalog/bulk";

export async function POST(request: NextRequest) {
  const bad = checkMutation(request);
  if (bad) return bad;
  const actor = await currentActor();
  if (!actor || actor.role !== "MERCHANT") return apiError(403, "FORBIDDEN");
  try {
    if (!await consumeRateLimit("catalog:save:" + actor.id, 30, 3600)) return apiError(429, "RATE_LIMITED");
    const body = await request.text();
    if (Buffer.byteLength(body, "utf8") > 3 * 1024 * 1024) return apiError(413, "BODY_TOO_LARGE");
    let raw: unknown;
    try { raw = JSON.parse(body); } catch { return apiError(400, "INVALID_JSON"); }
    const result = await saveCatalogBatch(actor, raw);
    if (!result.ok) return apiOk(result, 422);
    // A committed batch must remain a success even if the follow-up read fails.
    const products = await listOwnProducts(actor).catch(() => null);
    const catalog = products?.map(p => ({
      id: p.id, version: p.updatedAt.toISOString(), name: p.nameAr, description: p.description ?? "",
      price: (p.priceCents / 100).toFixed(2), categoryId: p.categoryId, barcode: p.barcode ?? "",
      stock: p.stockQuantity === null ? "" : String(p.stockQuantity), isAvailable: p.isAvailable,
    })) ?? null;
    return apiOk({ ...result, catalog });
  } catch (e) { return mapThrown(e); }
}
