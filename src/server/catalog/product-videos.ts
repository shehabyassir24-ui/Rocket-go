import "server-only";
import { randomUUID, createHash } from "node:crypto";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { Actor } from "@/lib/auth/permissions";
import { inspectCompressedVideo } from "@/lib/uploads/video-sniff";
import { VIDEO_MAX_BYTES } from "@/lib/uploads/video-policy";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { getStorage } from "@/server/uploads/storage";
import { subscribedMerchantWhere } from "@/server/memberships/active";
import { R2BudgetError } from "@/lib/storage/r2-budget";

// QA stores tiny synthetic fixtures in its disposable DB; production must never fall back to SQL/local writes.
export function videoStorageEnabled() {
  if (process.env.STORAGE_PROVIDER === "r2" || process.env.NODE_ENV === "test") return true;
  if (process.env.ROCKET_QA !== "1" || process.env.APP_URL !== "https://127.0.0.1:3443") return false;
  try {
    const dbUrl = new URL(process.env.DATABASE_URL ?? "");
    return ["127.0.0.1", "localhost"].includes(dbUrl.hostname) && dbUrl.pathname.endsWith("_e2e_test");
  } catch { return false; }
}
const requireVideoStorage = () => { if (!videoStorageEnabled()) throw new R2BudgetError(); return getStorage(); };
export const videoRevision = (key: string | null) => key ? createHash("sha256").update(key).digest("hex").slice(0, 24) : null;
const metadata = { id: true, videoKey: true, videoBytes: true, videoDurationMs: true } as const;
async function ownProduct(actor: Actor, productId: string) {
  if (actor.role !== "MERCHANT") throw new AuthorizationError();
  const product = await db.product.findFirst({ where: { id: productId, archivedAt: null, merchant: { ownerId: actor.id, status: "APPROVED", owner: { status: "ACTIVE" } } }, select: metadata });
  if (!product) throw new NotFoundError(); return product;
}
export type ProductVideoResult = { ok: true; size: number; durationMs: number } | { ok: false; error: "FILE_TOO_LARGE" | "INVALID_FILE" | "CONFLICT" };
export async function uploadProductVideo(actor: Actor, productId: string, bytes: Uint8Array): Promise<ProductVideoResult> {
  const product = await ownProduct(actor, productId);
  if (bytes.length > VIDEO_MAX_BYTES) return { ok: false, error: "FILE_TOO_LARGE" };
  const video = inspectCompressedVideo(bytes); if (!video) return { ok: false, error: "INVALID_FILE" };
  const key = `product-videos/${product.id}/${randomUUID()}.${video.ext}`;
  await requireVideoStorage().put(key, bytes); // guarded R2, no overwrite/refund. Failed DB commit leaves a private, budgeted orphan.
  return db.$transaction(async tx => {
    const changed = await tx.product.updateMany({ where: { id: product.id, archivedAt: null, videoKey: product.videoKey, merchant: { ownerId: actor.id, status: "APPROVED", owner: { status: "ACTIVE" } } }, data: { videoKey: key, videoBytes: bytes.length, videoDurationMs: video.durationMs } });
    if (changed.count !== 1) return { ok: false, error: "CONFLICT" } as const;
    await writeAudit({ actorId: actor.id, action: "PRODUCT_VIDEO_SET", entityType: "Product", entityId: product.id, before: { videoKey: product.videoKey }, after: { videoKey: key, sizeBytes: bytes.length, durationMs: video.durationMs } }, tx);
    return { ok: true, size: bytes.length, durationMs: video.durationMs } as const;
  });
}
/** Detach immediately from the catalog; immutable old objects remain accounted for until verified cleanup. */
export async function removeProductVideo(actor: Actor, productId: string): Promise<boolean> {
  const product = await ownProduct(actor, productId); if (!product.videoKey) return true;
  return db.$transaction(async tx => {
    const changed = await tx.product.updateMany({ where: { id: product.id, archivedAt: null, videoKey: product.videoKey, merchant: { ownerId: actor.id, status: "APPROVED", owner: { status: "ACTIVE" } } }, data: { videoKey: null, videoBytes: null, videoDurationMs: null } });
    if (changed.count !== 1) return false;
    await writeAudit({ actorId: actor.id, action: "PRODUCT_VIDEO_REMOVED", entityType: "Product", entityId: product.id, before: { videoKey: product.videoKey }, after: { videoKey: null } }, tx); return true;
  });
}
export async function productVideoMetadata(productId: string, actor?: Actor) {
  const product = actor ? await ownProduct(actor, productId) : await db.product.findFirst({ where: { id: productId, isAvailable: true, archivedAt: null, OR: [{ stockQuantity: null }, { stockQuantity: { gt: 0 } }], merchant: { status: "APPROVED", owner: { status: "ACTIVE" }, ...subscribedMerchantWhere() }, category: { isActive: true, archivedAt: null, OR: [{ parentId: null }, { parent: { isActive: true, archivedAt: null } }] } }, select: metadata });
  if (!product?.videoKey || !product.videoBytes || product.videoBytes > VIDEO_MAX_BYTES) return null;
  const contentType = product.videoKey.endsWith(".webm") ? "video/webm" : product.videoKey.endsWith(".mp4") ? "video/mp4" : null;
  if (!contentType || !product.videoKey.startsWith(`product-videos/${product.id}/`)) return null;
  return { key: product.videoKey, size: product.videoBytes, contentType, etag: `"${videoRevision(product.videoKey)}"` };
}
export async function productVideoBytes(key: string, size: number) {
  const bytes = await requireVideoStorage().get(key);
  return bytes && bytes.length === size && bytes.length <= VIDEO_MAX_BYTES ? bytes : null;
}
