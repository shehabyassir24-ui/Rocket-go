import "server-only";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError } from "@/server/errors";
import { countWantedForShop } from "@/server/wanted/service";

export interface MerchantHub {
  drivers: number;
  activeDrivers: number;
  unavailableProducts: number;
  pendingRefunds: number;
  overdueRefunds: number;
  rating: number | null;
  reviews30d: number;
  unreadNotifications: number;
  openComplaints: number;
  /** «مطلوب» requests this shop could answer and has not: all, and those nobody answered for a day. */
  wanted: { open: number; unanswered: number };
}

/** Live counts for the shop's management hub (only the owner's own shop). */
export async function loadMerchantHub(actor: Actor, now = new Date()): Promise<MerchantHub | null> {
  if (actor.role !== "MERCHANT") throw new AuthorizationError();
  const shop = await db.merchant.findUnique({ where: { ownerId: actor.id }, select: { id: true, businessType: true } });
  if (!shop) return null;
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const [drivers, activeDrivers, unavailableProducts, pendingRefunds, overdueRefunds, rating, reviews30d, unreadNotifications, openComplaints, wanted] = await Promise.all([
    db.driver.count({ where: { merchantId: shop.id } }),
    db.driver.count({ where: { merchantId: shop.id, isActive: true } }),
    db.product.count({ where: { merchantId: shop.id, archivedAt: null, isAvailable: false } }),
    db.refund.count({ where: { order: { merchantId: shop.id }, status: { in: ["PENDING", "UNDER_REVIEW"] } } }),
    db.refund.count({ where: { order: { merchantId: shop.id }, status: "PENDING", dueAt: { lt: now } } }),
    db.shopReview.aggregate({ where: { merchantId: shop.id, hiddenAt: null }, _avg: { rating: true } }),
    db.shopReview.count({ where: { merchantId: shop.id, createdAt: { gte: since } } }),
    db.notification.count({ where: { userId: actor.id, readAt: null } }),
    db.complaint.count({ where: { merchantId: shop.id, status: { in: ["OPEN", "IN_REVIEW"] } } }),
    countWantedForShop(shop.id, shop.businessType, now),
  ]);
  return {
    drivers,
    activeDrivers,
    unavailableProducts,
    pendingRefunds,
    overdueRefunds,
    rating: rating._avg.rating === null ? null : Math.round(rating._avg.rating * 10) / 10,
    reviews30d,
    unreadNotifications,
    openComplaints,
    wanted,
  };
}
