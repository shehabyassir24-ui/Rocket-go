import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { optimizeCatalogPhoto } from "@/server/uploads/catalog-photo";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { getStorage } from "@/server/uploads/storage";

export type ProductImageResult = { ok: true } | { ok: false; error: "INVALID_FILE" | "FILE_TOO_LARGE" };

/** The shop owner sets the picture of one of THEIR products; an administrator with the catalog permission can set any product's. The file type is decided from its bytes, never from the name sent. */
export async function uploadProductImage(actor: Actor, productId: string, bytes: Uint8Array): Promise<ProductImageResult> {
  const isAdmin = actor.role === "ADMIN" && hasPermission(actor, "catalog.manage");
  if (actor.role !== "MERCHANT" && !isAdmin) throw new AuthorizationError();
  const product = await db.product.findFirst({ where: { id: productId, ...(isAdmin ? {} : { merchant: { ownerId: actor.id, status: "APPROVED" } }), archivedAt: null } }); // owner-scoped unless an administrator
  if (!product) throw new NotFoundError();
  const optimized = await optimizeCatalogPhoto(bytes, "product");
  if (!optimized.ok) return optimized;
  const key = `product-images/${product.id}/${randomUUID()}.webp`;
  await getStorage().put(key, optimized.bytes); // a new key each time: nothing is overwritten, caches never show a stale picture
  await db.$transaction(async (tx) => {
    await tx.product.update({ where: { id: product.id }, data: { imageKey: key } });
    await writeAudit({ actorId: actor.id, action: "PRODUCT_IMAGE_SET", entityType: "Product", entityId: product.id, before: { imageKey: product.imageKey }, after: { imageKey: key, sizeBytes: optimized.bytes.length, originalBytes: bytes.length } }, tx);
  });
  return { ok: true };
}

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/**
 * Public read: only for products a shopper can see (available, not archived, approved shop).
 * The ETag is the stored key's file name (a new one per upload), so a browser that already has this picture gets
 * "not modified" without the bytes being read from storage at all.
 */
export async function readProductImage(productId: string, ifNoneMatch?: string | null): Promise<{ etag: string; bytes: Uint8Array | null; contentType: string } | null> {
  const product = await db.product.findFirst({ where: { id: productId, isAvailable: true, archivedAt: null, merchant: { status: "APPROVED" } }, select: { imageKey: true } });
  if (!product?.imageKey) return null;
  const contentType = TYPES[product.imageKey.split(".").pop() ?? ""];
  if (!contentType) return null;
  const etag = `"${product.imageKey.split("/").pop()}"`;
  if (ifNoneMatch === etag) return { etag, bytes: null, contentType };
  const bytes = await getStorage().get(product.imageKey);
  return bytes ? { etag, bytes, contentType } : null;
}
