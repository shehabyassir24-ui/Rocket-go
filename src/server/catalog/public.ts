import { isFreeTrialAt } from "@/lib/memberships/rules";
import "server-only";
import { videoRevision } from "@/server/catalog/product-videos";
import { publicImageRevision } from "@/server/uploads/public-image";
import { db } from "@/lib/db";
import { isOpenAt, validateOpeningHours } from "@/lib/catalog/opening-hours";
import { parseSocialLinks, type SocialLinks } from "@/lib/catalog/shop-contact";
import { getOrderBalanceRequired, isPaused } from "@/server/merchants/availability";
import { subscribedMerchantWhere } from "@/server/memberships/active";

/**
 * Customer-facing catalog reads (the browsing UI arrives in Phase 4). Only APPROVED merchants, only products that
 * are not archived and sit in an active category are returned, and only public fields: no owner ids, no phone numbers
 * of the owner account, no review or tier data. A shop whose OWNER account is suspended is hidden too, even though
 * its own review status stays APPROVED (reactivating the account brings it back).
 */
export async function listPublicMerchants(filter: { q?: string; businessType?: string; ids?: string[] } = {}, at: Date = new Date()) {
  const q = (filter.q ?? "").trim().slice(0, 60);
  const [minimum, rows] = await Promise.all([getOrderBalanceRequired(), db.merchant.findMany({
    where: {
      status: "APPROVED",
      owner: { status: "ACTIVE" }, // a suspended owner account hides the shop from customers
      ...subscribedMerchantWhere(at), // listed only while the monthly subscription (or free first month) runs
      ...(filter.businessType === "phone_repair" ? { OR: [{ businessType: "phone_repair" }, { businessType: "phones", phoneRepairEnabled: true }] } : filter.businessType ? { businessType: filter.businessType } : {}),
      ...(filter.ids ? { id: { in: filter.ids } } : {}),
      ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
    },
    orderBy: [{ membership: { grantedTier: "desc" } }, { name: "asc" }], // premium shops first
    take: 100,
    select: { id: true, name: true, description: true, businessType: true, phoneRepairEnabled: true, address: true, openingHours: true, imageKey: true, pausedUntil: true, prepMinutes: true, membership: { select: { grantedTier: true, trialEndsAt: true, expiresAt: true } }, owner: { select: { starAccount: { select: { balance: true } } } } },
  })]);
  return rows.map((r) => {
    const hours = r.openingHours === null ? null : validateOpeningHours(r.openingHours);
    const busy = isPaused(r.pausedUntil, at);
    const isOpen = isOpenAt(hours?.ok ? hours.value : null, at) && !busy;
    return { id: r.id, name: r.name, description: r.description, businessType: r.businessType, phoneRepairEnabled: r.businessType === "phone_repair" || (r.businessType === "phones" && r.phoneRepairEnabled), address: r.address, hasImage: r.imageKey !== null, imageRevision: publicImageRevision(r.imageKey), isOpen, orderAvailable: isOpen && (isFreeTrialAt(r.membership, at) || (r.owner.starAccount?.balance ?? 0) >= minimum), busy, prepMinutes: r.prepMinutes, featured: r.membership?.grantedTier === "BUSINESS" };
  });
}

export async function getPublicMenu(merchantId: string, filter: { q?: string; categoryId?: string; productId?: string; page?: number } = {}) {
  const shop = await db.merchant.findFirst({ where: { id: merchantId, status: "APPROVED", owner: { status: "ACTIVE" }, ...subscribedMerchantWhere() }, select: { id: true, name: true, description: true } });
  if (!shop) return null;
  const q = (filter.q ?? "").trim().slice(0, 60);
  const products = await db.product.findMany({
    where: {
      merchantId: shop.id,
      archivedAt: null,
      category: { isActive: true, archivedAt: null, OR: [{ parentId: null }, { parent: { isActive: true, archivedAt: null } }] },
      ...(filter.productId ? { id: filter.productId } : {}),
      ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
      ...(q ? { nameAr: { contains: q, mode: "insensitive" as const } } : {}),
    },
    orderBy: [{ category: { sortOrder: "asc" } }, { nameAr: "asc" }, { id: "asc" }],
    skip: filter.page ? (Math.max(1, Math.min(10000, filter.page)) - 1) * 60 : 0,
    take: filter.page ? 61 : filter.productId ? 1 : 300,
    select: { id: true, nameAr: true, description: true, priceCents: true, isAvailable: true, stockQuantity: true, categoryId: true, imageKey: true, videoKey: true },
  });
  return {
    merchant: shop,
    hasMore: filter.page ? products.length > 60 : false,
    products: (filter.page ? products.slice(0, 60) : products).map(({ imageKey, videoKey, stockQuantity, ...p }) => ({ ...p, isAvailable: p.isAvailable && stockQuantity !== 0, hasImage: imageKey !== null, imageRevision: publicImageRevision(imageKey), hasVideo: !!videoKey && p.isAvailable && stockQuantity !== 0, videoRevision: videoRevision(videoKey) })),
  };
}

/**
 * Public contact details of an approved shop: the business number the owner gave plus the extra numbers and social links
 * an admin added. Links are re-validated on the way out. Returns null when the shop is not publicly visible.
 */
export async function getPublicShopContact(merchantId: string): Promise<{ phones: string[]; social: SocialLinks } | null> {
  const shop = await db.merchant.findFirst({
    where: { id: merchantId, status: "APPROVED", owner: { status: "ACTIVE" }, ...subscribedMerchantWhere() },
    select: { phone: true, contactPhones: true, socialLinks: true },
  });
  if (!shop) return null;
  const phones = [...new Set([...(shop.phone ? [shop.phone] : []), ...shop.contactPhones])];
  return { phones, social: parseSocialLinks(shop.socialLinks) };
}

/** Title, description and picture flag of an approved shop, for its search-result and link-preview metadata. */
export async function getPublicShopMeta(merchantId: string): Promise<{ name: string; description: string | null; hasImage: boolean } | null> {
  if (typeof merchantId !== "string" || merchantId.length > 64) return null;
  const shop = await db.merchant.findFirst({
    where: { id: merchantId, status: "APPROVED", owner: { status: "ACTIVE" }, ...subscribedMerchantWhere() },
    select: { name: true, description: true, imageKey: true },
  });
  return shop ? { name: shop.name, description: shop.description, hasImage: shop.imageKey !== null } : null;
}
