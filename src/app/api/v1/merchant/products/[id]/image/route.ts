import { NextResponse } from "next/server";
import { apiError, currentActor, mapThrown } from "@/server/api/http";
import { db } from "@/lib/db";
import { getStorage } from "@/server/uploads/storage";

const types: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
/** Private preview of the merchant's own product even if it is unavailable. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await currentActor();
    if (!actor || actor.role !== "MERCHANT") return apiError(403, "FORBIDDEN");
    const { id } = await context.params;
    const product = await db.product.findFirst({ where: { id, archivedAt: null, merchant: { ownerId: actor.id } }, select: { imageKey: true } });
    const key = product?.imageKey;
    if (!key) return apiError(404, "NOT_FOUND");
    const bytes = await getStorage().get(key);
    const contentType = types[key.split(".").pop() ?? ""];
    if (!bytes || !contentType) return apiError(404, "NOT_FOUND");
    return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch (e) { return mapThrown(e); }
}
