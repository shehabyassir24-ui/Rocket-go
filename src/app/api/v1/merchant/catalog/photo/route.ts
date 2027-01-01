import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, checkMutation, currentActor, mapThrown, readJson } from "@/server/api/http";
import { consumeStrictRateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { requireOwnApprovedMerchant } from "@/server/catalog/products";
import { generateCatalogPhoto, photoAIConfigured } from "@/server/catalog/photo-ai";

export const maxDuration = 90;
const input = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("shop"), consent: z.literal(true) }),
  z.object({ kind: z.literal("product"), productId: z.string().min(1).max(64), consent: z.literal(true) }),
]);

/** Returns a private, temporary illustration. Nothing is saved or published until the merchant confirms the preview. */
export async function POST(request: NextRequest) {
  const bad = checkMutation(request);
  if (bad) return bad;
  try {
    const actor = await currentActor();
    if (!actor || actor.role !== "MERCHANT") return apiError(403, "FORBIDDEN");
    const shop = await requireOwnApprovedMerchant(actor, db);
    const parsed = await readJson(request, input);
    if (!parsed.ok) return parsed.response;
    const args = parsed.data;
    const product = args.kind === "product" ? await db.product.findFirst({ where: { merchantId: shop.id, id: args.productId, archivedAt: null }, select: { nameAr: true, description: true } }) : null;
    if (args.kind === "product" && !product) return apiError(404, "NOT_FOUND");
    if (!photoAIConfigured()) return apiError(503, "AI_NOT_CONFIGURED");
    if (!(await consumeStrictRateLimit("photo-ai:" + actor.id, 8, 86400)) || !(await consumeStrictRateLimit("photo-ai:global", 60, 86400))) return apiError(429, "RATE_LIMITED");
    try {
      // For shops use the business category only (never the real address, contacts, or merchant name).
      const category = args.kind === "shop" ? await db.businessType.findUnique({ where: { code: shop.businessType }, select: { nameAr: true } }) : null;
      const bytes = await generateCatalogPhoto(args.kind, product?.nameAr ?? category?.nameAr ?? shop.businessType, product?.description ?? "");
      return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    } catch (error) { return error instanceof Error && error.message === "AI_QUOTA_EXCEEDED" ? apiError(429, "AI_QUOTA_EXCEEDED", "وصلنا للحد المجاني اليوم. جرّب بكرة أو ارفع صورة.") : apiError(502, "IMAGE_GENERATION_FAILED"); }
  } catch (e) { return mapThrown(e); }
}
