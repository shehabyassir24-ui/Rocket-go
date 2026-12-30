import "server-only";
import { LIVE_LOCATION_MAX_AGE_MS } from "@/lib/geo-point";
import { db } from "@/lib/db";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import type { Eta } from "@/lib/eta";
import { etaForOrders } from "@/server/tracking/eta";

/**
 * Live position of the driver carrying an order. The driver's phone sends its position while the driver holds at
 * least one undelivered order (assigned or picked up); nothing is stored otherwise, and only the LAST position is kept
 * (no route history). The customer and the shop of an order see it only while that order is on its way.
 */

const CARRYING = ["DRIVER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"] as const;
/** A position older than this is treated as unknown (phone off, no signal). */
const FRESH_MS = LIVE_LOCATION_MAX_AGE_MS;

export type ShareResult = { ok: true; sharing: boolean } | { ok: false; error: "INVALID_REQUEST" };

export async function shareLocation(actor: Actor, input: { lat: number; lng: number; accuracyM?: number | null }): Promise<ShareResult> {
  if (actor.role !== "DRIVER") throw new AuthorizationError();
  const { lat, lng } = input;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ok: false, error: "INVALID_REQUEST" };
  const accuracyM = typeof input.accuracyM === "number" && Number.isFinite(input.accuracyM) && input.accuracyM >= 0 ? Math.min(input.accuracyM, 100_000) : null;
  const driver = await db.driver.findUnique({ where: { userId: actor.id }, select: { id: true, isActive: true } });
  if (!driver || !driver.isActive) return { ok: true, sharing: false }; // no driver profile yet, or paused: nothing to share
  const carrying = await db.deliveryRecord.count({ where: { driverId: driver.id, order: { deliveryStatus: { in: [...CARRYING] } } } });
  if (carrying === 0) {
    await db.driverLocation.deleteMany({ where: { driverId: driver.id } }); // done for now: forget the position
    return { ok: true, sharing: false };
  }
  await db.driverLocation.upsert({ where: { driverId: driver.id }, create: { driverId: driver.id, lat, lng, accuracyM }, update: { lat, lng, accuracyM } });
  return { ok: true, sharing: true };
}

/** Does this driver currently carry an order (so their phone should share its position)? */
export async function driverIsCarrying(userId: string): Promise<boolean> {
  const driver = await db.driver.findUnique({ where: { userId }, select: { id: true, isActive: true } });
  if (!driver?.isActive) return false;
  return (await db.deliveryRecord.count({ where: { driverId: driver.id, order: { deliveryStatus: { in: [...CARRYING] } } } })) > 0;
}

export interface Point {
  lat: number;
  lng: number;
}
export interface Tracking {
  deliveryStatus: string;
  driver: (Point & { name: string; updatedAt: string; accuracyM: number | null }) | null;
  shop: (Point & { name: string }) | null;
  destination: Point | null;
  /** Expected arrival window, in minutes from now. */
  eta: Eta | null;
}

function point(lat: number | null | undefined, lng: number | null | undefined): Point | null {
  return typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;
}

export async function getTracking(actor: Actor, orderId: string): Promise<Tracking> {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      customerId: true,
      orderStatus: true,
      deliveryStatus: true,
      addressSnap: true,
      merchant: { select: { ownerId: true, name: true, lat: true, lng: true } },
      delivery: { select: { assignedAt: true, driver: { select: { user: { select: { name: true } }, location: true } } } },
    },
  });
  if (!order) throw new NotFoundError();
  const isCustomer = actor.role === "CUSTOMER" && order.customerId === actor.id;
  const isShop = actor.role === "MERCHANT" && order.merchant.ownerId === actor.id;
  if (!isCustomer && !isShop && !hasPermission(actor, "orders.view")) throw new NotFoundError();

  const snap = (order.addressSnap ?? null) as { lat?: number | null; lng?: number | null } | null;
  const accepted = !["AWAITING_PAYMENT", "AWAITING_MERCHANT_APPROVAL", "REJECTED"].includes(order.orderStatus);
  const loc = order.delivery?.driver?.location;
  const live = (CARRYING as readonly string[]).includes(order.deliveryStatus) && loc && (!order.delivery?.assignedAt || loc.updatedAt >= order.delivery.assignedAt) && Date.now() - loc.updatedAt.getTime() < FRESH_MS;
  return {
    deliveryStatus: order.deliveryStatus,
    driver: live && loc ? { lat: loc.lat, lng: loc.lng, accuracyM: loc.accuracyM, updatedAt: loc.updatedAt.toISOString(), name: order.delivery!.driver!.user.name } : null,
    shop: point(order.merchant.lat, order.merchant.lng) ? { ...point(order.merchant.lat, order.merchant.lng)!, name: order.merchant.name } : null,
    destination: isCustomer || accepted ? point(snap?.lat, snap?.lng) : null,
    eta: (await etaForOrders([orderId])).get(orderId) ?? null,
  };
}
