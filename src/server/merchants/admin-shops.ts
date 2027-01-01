import "server-only";
import { tellNewShopAboutWanted } from "@/server/wanted/service";
import { grantTrialMembership } from "@/server/memberships/service";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { validateMerchantInput, type MerchantField } from "@/lib/catalog/merchant-input";
import { validateShopContact, type ShopContactField, type SocialKey } from "@/lib/catalog/shop-contact";
import { alwaysOpenWeek } from "@/lib/catalog/opening-hours";
import { optimizeCatalogPhoto } from "@/server/uploads/catalog-photo";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { getStorage } from "@/server/uploads/storage";

export interface AdminShopInput {
  name?: string;
  description?: string;
  businessType?: string;
  phone?: string;
  address?: string;
  lat?: string;
  lng?: string;
  phones?: string;
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  whatsapp?: string;
  website?: string;
}
type Field = MerchantField | ShopContactField | "owner";
export type AdminShopResult = { ok: true; id: string } | { ok: false; error: "INVALID"; errors: Partial<Record<Field, string>> };

function need(actor: Actor): void {
  if (!hasPermission(actor, "merchants.review")) throw new AuthorizationError();
}

/** Active merchant accounts that do not own a shop yet: the choices for "who owns this shop". */
export async function listOwnerCandidates(actor: Actor) {
  need(actor);
  return db.user.findMany({ where: { role: "MERCHANT", status: "ACTIVE", merchant: null }, orderBy: { name: "asc" }, take: 200, select: { id: true, name: true, phone: true } });
}

function parse(input: AdminShopInput) {
  const base = validateMerchantInput(input);
  const social: Partial<Record<SocialKey, string>> = {};
  for (const key of ["facebook", "instagram", "tiktok", "whatsapp", "website"] as const) if (input[key]) social[key] = input[key]!;
  const contact = validateShopContact({ ...(input.phones !== undefined ? { phones: input.phones } : {}), ...social });
  const errors: Partial<Record<Field, string>> = { ...(base.ok ? {} : base.errors), ...(contact.ok ? {} : contact.errors) };
  return { base, contact, errors };
}

/**
 * An admin adds a shop and chooses its owner (an existing active merchant account without a shop). The shop is approved
 * at once; from then on orders for it reach that owner like any other shop's. Audited with admin, owner and shop.
 */
export async function createShopByAdmin(actor: Actor, ownerId: string, input: AdminShopInput): Promise<AdminShopResult> {
  need(actor);
  const { base, contact, errors } = parse(input);
  if (!base.ok || !contact.ok) return { ok: false, error: "INVALID", errors };
  return db.$transaction(async (tx): Promise<AdminShopResult> => {
    const owner = await tx.user.findFirst({ where: { id: ownerId, role: "MERCHANT", status: "ACTIVE", merchant: null }, select: { id: true } });
    if (!owner) return { ok: false, error: "INVALID", errors: { owner: "اختر صاحب نشاط صالحاً (حساب تاجر مفعّل ليس له نشاط)." } };
    const type = await tx.businessType.findUnique({ where: { code: base.value.businessType } });
    if (!type?.isActive) return { ok: false, error: "INVALID", errors: { businessType: "نوع النشاط غير متاح." } };
    const created = await tx.merchant.create({
      data: {
        ownerId: owner.id,
        openingHours: alwaysOpenWeek() as unknown as Prisma.InputJsonValue,
        ...base.value,
        contactPhones: contact.value.contactPhones,
        ...(contact.value.socialLinks ? { socialLinks: contact.value.socialLinks as Prisma.InputJsonValue } : {}),
        status: "APPROVED",
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    });
    await grantTrialMembership(tx, created.id, owner.id, actor.id); // free first month, as for any approved shop
    await tellNewShopAboutWanted(tx, created.id, owner.id, created.businessType);
    await writeAudit({ actorId: actor.id, action: "MERCHANT_CREATED_BY_ADMIN", entityType: "Merchant", entityId: created.id, after: { name: base.value.name, businessType: base.value.businessType, ownerId: owner.id } }, tx);
    return { ok: true, id: created.id };
  });
}

/** An admin edits any shop's details (name, address, contacts...). Validated like the owner's own form; before/after audited. */
export async function updateShopByAdmin(actor: Actor, merchantId: string, input: AdminShopInput): Promise<AdminShopResult> {
  need(actor);
  const { base, contact, errors } = parse(input);
  if (!base.ok || !contact.ok) return { ok: false, error: "INVALID", errors };
  return db.$transaction(async (tx): Promise<AdminShopResult> => {
    const shop = await tx.merchant.findUnique({ where: { id: merchantId } });
    if (!shop) throw new NotFoundError();
    const type = await tx.businessType.findUnique({ where: { code: base.value.businessType } });
    if (!type?.isActive && base.value.businessType !== shop.businessType) return { ok: false, error: "INVALID", errors: { businessType: "نوع النشاط غير متاح." } };
    await tx.merchant.update({
      where: { id: shop.id },
      data: { ...base.value, contactPhones: contact.value.contactPhones, socialLinks: (contact.value.socialLinks ?? null) as Prisma.InputJsonValue },
    });
    await writeAudit(
      {
        actorId: actor.id,
        action: "MERCHANT_UPDATED_BY_ADMIN",
        entityType: "Merchant",
        entityId: shop.id,
        before: { name: shop.name, address: shop.address, businessType: shop.businessType, phone: shop.phone, contactPhones: shop.contactPhones },
        after: { name: base.value.name, address: base.value.address, businessType: base.value.businessType, phone: base.value.phone, contactPhones: contact.value.contactPhones },
      },
      tx,
    );
    return { ok: true, id: shop.id };
  });
}

export type ShopImageResult = { ok: true } | { ok: false; error: "INVALID_FILE" | "FILE_TOO_LARGE" };

/** The file type is decided from the bytes, never the name. A new key each time, so nothing is overwritten or cached stale. */
export async function uploadShopImage(actor: Actor, merchantId: string, bytes: Uint8Array): Promise<ShopImageResult> {
  need(actor);
  const shop = await db.merchant.findUnique({ where: { id: merchantId }, select: { id: true, imageKey: true } });
  if (!shop) throw new NotFoundError();
  const optimized = await optimizeCatalogPhoto(bytes, "shop");
  if (!optimized.ok) return optimized;
  const key = `shop-images/${shop.id}/${randomUUID()}.webp`;
  await getStorage().put(key, optimized.bytes);
  await db.$transaction(async (tx) => {
    await tx.merchant.update({ where: { id: shop.id }, data: { imageKey: key } });
    await writeAudit({ actorId: actor.id, action: "MERCHANT_IMAGE_SET", entityType: "Merchant", entityId: shop.id, before: { imageKey: shop.imageKey }, after: { imageKey: key, sizeBytes: optimized.bytes.length, originalBytes: bytes.length } }, tx);
  });
  return { ok: true };
}

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Public read: only for approved shops. Same ETag rule as product pictures (the stored file name, new per upload). */
export async function readShopImage(merchantId: string, ifNoneMatch?: string | null): Promise<{ etag: string; bytes: Uint8Array | null; contentType: string } | null> {
  const shop = await db.merchant.findFirst({ where: { id: merchantId, status: "APPROVED" }, select: { imageKey: true } });
  if (!shop?.imageKey) return null;
  const contentType = TYPES[shop.imageKey.split(".").pop() ?? ""];
  if (!contentType) return null;
  const etag = `"${shop.imageKey.split("/").pop()}"`;
  if (ifNoneMatch === etag) return { etag, bytes: null, contentType };
  const bytes = await getStorage().get(shop.imageKey);
  return bytes ? { etag, bytes, contentType } : null;
}
