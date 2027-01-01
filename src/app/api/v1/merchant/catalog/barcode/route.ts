import { z } from "zod";
import type { NextRequest } from "next/server";
import { apiError, apiOk, checkMutation, currentActor, mapThrown, readJson } from "@/server/api/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { BARCODE_PATTERN, normalizeBarcode } from "@/lib/catalog/product-input";
import { lookupCatalogBarcode } from "@/server/catalog/bulk";
const schema = z.object({ barcode: z.string().max(64).transform(normalizeBarcode).refine(v => BARCODE_PATTERN.test(v)) }).strict();
export async function POST(request: NextRequest) {
  const bad = checkMutation(request);
  if (bad) return bad;
  const actor = await currentActor();
  if (!actor || actor.role !== "MERCHANT") return apiError(403, "FORBIDDEN");
  const parsed = await readJson(request, schema);
  if (!parsed.ok) return parsed.response;
  try {
    if (!await consumeRateLimit("catalog:barcode:" + actor.id, 1200, 3600)) return apiError(429, "RATE_LIMITED");
    return apiOk(await lookupCatalogBarcode(actor, parsed.data.barcode));
  } catch (e) { return mapThrown(e); }
}
