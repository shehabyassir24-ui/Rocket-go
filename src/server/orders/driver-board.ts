import "server-only";
import { hasDriverCapacity, lockTrip } from "./driver-capacity";
import type { DeliveryStatus, OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { deliverySplit } from "@/lib/delivery-split";
import { writeAudit } from "@/lib/audit";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { notifyInTx } from "@/server/notifications/service";
import { setDeliveryStatus } from "@/server/orders/delivery";
import type { Tx } from "@/server/orders/lifecycle";
import { joinSiblingDriver, siblingDriverId } from "@/server/orders/shared-driver";

/** The open board: an order is on it once the shop accepted it and the payment is confirmed, until a driver takes it. */
const BOARD_ORDER_STATUS: OrderStatus[] = ["APPROVED", "PREPARING", "READY"];
const BOARD_DELIVERY_STATUS: DeliveryStatus[] = ["NOT_STARTED", "AWAITING_DRIVER"];
/** Technical cap so one driver cannot hoard the board (not a business rule): orders held and not yet delivered. */

export type ClaimResult = { ok: true } | { ok: false; error: "NOT_AVAILABLE" | "TAKEN" | "RATE_CHANGED" | "CAPACITY"; takenBy?: string };
export type ReleaseResult = { ok: true } | { ok: false; error: "WRONG_STATE" };

async function currentDriver(tx: Tx, actor: Actor) {
  if (actor.role !== "DRIVER") throw new AuthorizationError();
  const user = await tx.user.findUnique({ where: { id: actor.id }, select: { status: true } });
  if (!user || user.status !== "ACTIVE") throw new AuthorizationError();
  const driver = await tx.driver.upsert({ where: { userId: actor.id }, create: { userId: actor.id, merchantId: null }, update: {} });
  if (!driver.isActive) throw new AuthorizationError();
  return driver;
}

async function holderName(tx: Tx, orderId: string): Promise<string | undefined> {
  const record = await tx.deliveryRecord.findUnique({ where: { orderId }, include: { driver: { include: { user: { select: { name: true } } } } } });
  return record?.driver?.user.name;
}

/**
 * What a driver may see before accepting: the shop(s) and the area, the fee. NOT the customer's name, phone or exact
 * address. Shops of the same customer order are shown as ONE trip (one driver carries all of them); a shop whose
 * sibling is already carried is left off (it joins that driver when it is ready).
 */
export async function listBoard(actor: Actor) {
  if (actor.role !== "DRIVER") throw new AuthorizationError();
  const [driver, configuredPercent] = await Promise.all([db.driver.findUnique({ where: { userId: actor.id }, select: { merchantId: true } }), getSetting("orders.rocket_rider_percent")]);
  const riderPercent = driver?.merchantId ? null : configuredPercent;
  const rows = await db.order.findMany({
    where: { orderStatus: { in: BOARD_ORDER_STATUS }, paymentStatus: "CONFIRMED", deliveryStatus: { in: BOARD_DELIVERY_STATUS } },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: { id: true, number: true, parentOrderId: true, orderStatus: true, deliveryFeeCents: true, rewardKind: true, addressSnap: true, createdAt: true, merchant: { select: { name: true, address: true } } },
  });
  const parents = [...new Set(rows.map((r) => r.parentOrderId).filter((p): p is string => typeof p === "string"))];
  const carried = parents.length
    ? new Set((await db.order.findMany({ where: { parentOrderId: { in: parents }, deliveryStatus: { in: ["DRIVER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"] } }, select: { parentOrderId: true } })).map((o) => o.parentOrderId))
    : new Set<string | null>();
  const zoneIds = [...new Set(rows.map((r) => (r.addressSnap as { zoneId?: string } | null)?.zoneId).filter((z): z is string => typeof z === "string"))];
  const zones = zoneIds.length ? await db.deliveryZone.findMany({ where: { id: { in: zoneIds } }, select: { id: true, name: true } }) : [];
  const zoneName = new Map(zones.map((z) => [z.id, z.name]));

  type Card = { orderId: string; number: number; shop: string; shopAddress: string | null; zone: string | null; ready: boolean; feeCents: number; riderPercent: number | null; eligibleFeeCents: number; rocketShareCents: number; excludedRewardCount: number; createdAt: Date; stops: { shop: string; shopAddress: string | null; ready: boolean }[] };
  const cards: Card[] = [];
  const byParent = new Map<string, Card>();
  for (const r of rows) {
    if (r.parentOrderId && carried.has(r.parentOrderId)) continue;
    const stop = { shop: r.merchant.name, shopAddress: r.merchant.address, ready: r.orderStatus === "READY" };
    const split = deliverySplit(r.deliveryFeeCents, riderPercent, r.rewardKind);
    const existing = r.parentOrderId ? byParent.get(r.parentOrderId) : undefined;
    if (existing) {
      existing.stops.push(stop);
      existing.feeCents += r.deliveryFeeCents;
      existing.eligibleFeeCents += split.rocketShareCents !== null ? r.deliveryFeeCents : 0;
      existing.rocketShareCents += split.rocketShareCents ?? 0;
      existing.excludedRewardCount += r.rewardKind === "FREE_DELIVERY" ? 1 : 0;
      existing.ready = existing.ready && stop.ready;
      existing.shop = existing.stops.map((s) => s.shop).join(" + ");
      continue;
    }
    const card: Card = {
      orderId: r.id,
      number: r.number,
      shop: r.merchant.name,
      shopAddress: r.merchant.address,
      zone: zoneName.get((r.addressSnap as { zoneId?: string } | null)?.zoneId ?? "") ?? null,
      ready: stop.ready,
      feeCents: r.deliveryFeeCents,
      riderPercent, eligibleFeeCents: split.rocketShareCents !== null ? r.deliveryFeeCents : 0, rocketShareCents: split.rocketShareCents ?? 0, excludedRewardCount: r.rewardKind === "FREE_DELIVERY" ? 1 : 0,
      createdAt: r.createdAt,
      stops: [stop],
    };
    cards.push(card);
    if (r.parentOrderId) byParent.set(r.parentOrderId, card);
  }
  return cards;
}

/** First driver wins. Someone else already holding it is answered with that driver's name. */
export async function claimOrder(actor: Actor, orderId: string, expectedRiderPercent?: number | null): Promise<ClaimResult> {
  const configuredPercent = await getSetting("orders.rocket_rider_percent");
  return db.$transaction(async (tx): Promise<ClaimResult> => {
    const driver = await currentDriver(tx, actor);
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { merchant: true } });
    if (!order) throw new NotFoundError();
    if (!BOARD_ORDER_STATUS.includes(order.orderStatus) || order.paymentStatus !== "CONFIRMED") {
      return order.deliveryStatus === "DRIVER_ASSIGNED" || order.deliveryStatus === "PICKED_UP" ? { ok: false, error: "TAKEN", takenBy: await holderName(tx, orderId) } : { ok: false, error: "NOT_AVAILABLE" };
    }
    if (!BOARD_DELIVERY_STATUS.includes(order.deliveryStatus)) {
      return order.deliveryStatus === "DRIVER_ASSIGNED" || order.deliveryStatus === "PICKED_UP" ? { ok: false, error: "TAKEN", takenBy: await holderName(tx, orderId) } : { ok: false, error: "NOT_AVAILABLE" };
    }
    const riderPercent = driver.merchantId ? null : configuredPercent;
    // A driver must have seen the same rate before accepting; legacy/internal callers
    // can omit the expectation only when the split is disabled.
    if ((expectedRiderPercent ?? null) !== riderPercent) return { ok: false, error: "RATE_CHANGED" };
    await lockTrip(tx, order.parentOrderId);
    const holder = await siblingDriverId(tx, order);
    if (holder && holder !== driver.id) return { ok: false, error: "TAKEN" };
    if (!await hasDriverCapacity(tx, driver.id, order.customerId)) return { ok: false, error: "CAPACITY" };
    const split = deliverySplit(order.deliveryFeeCents, riderPercent, order.rewardKind);
    // Atomic: only one driver can flip the order out of the board states.
    const won = await tx.order.updateMany({ where: { id: order.id, deliveryStatus: order.deliveryStatus, orderStatus: order.orderStatus }, data: { deliveryStatus: "DRIVER_ASSIGNED" } });
    if (won.count !== 1) {
      const name = await holderName(tx, orderId);
      return name ? { ok: false, error: "TAKEN", takenBy: name } : { ok: false, error: "NOT_AVAILABLE" };
    }
    const now = new Date();
    await tx.orderEvent.create({ data: { orderId, field: "deliveryStatus", fromValue: order.deliveryStatus, toValue: "DRIVER_ASSIGNED", actorId: actor.id, note: `driver ${driver.id} accepted from the board` } });
    await tx.deliveryRecord.upsert({
      where: { orderId },
      create: { orderId, driverId: driver.id, feeExpectedCents: order.deliveryFeeCents, assignedAt: now, ...split },
      update: { driverId: driver.id, assignedAt: now, pickedUpAt: null, deliveredAt: null, ...split },
    });
    const me = await tx.user.findUniqueOrThrow({ where: { id: actor.id }, select: { name: true } });
    await notifyInTx(tx, { userId: order.merchant.ownerId, type: "DELIVERY_ASSIGNED", title: "سائق قبل الطلب", body: `السائق ${me.name} قبل توصيل الطلب رقم ${order.number}.`, data: { orderId }, dedupeKey: `board-claimed-shop:${orderId}:${now.getTime()}` });
    await notifyInTx(tx, { userId: order.customerId, type: "DELIVERY_ASSIGNED", title: "سائق في طريقه لاستلام طلبك", body: `السائق ${me.name} قبل توصيل طلبك رقم ${order.number}.`, data: { orderId }, dedupeKey: `board-claimed-customer:${orderId}:${now.getTime()}` });
    await writeAudit({ actorId: actor.id, action: "DELIVERY_CLAIMED", entityType: "Order", entityId: orderId, after: { driverId: driver.id } }, tx);
    // Same customer order from other shops: this driver carries those too (the ones already ready for a driver now,
    // the others join when their shop accepts, see shared-driver.ts).
    if (order.parentOrderId) {
      const siblings = await tx.order.findMany({ where: { parentOrderId: order.parentOrderId, id: { not: order.id }, orderStatus: { in: BOARD_ORDER_STATUS }, paymentStatus: "CONFIRMED", deliveryStatus: { in: BOARD_DELIVERY_STATUS } }, select: { id: true } });
      for (const s of siblings) await joinSiblingDriver(tx, s.id, actor.id);
    }
    return { ok: true };
  });
}

/** The driver changes their mind before picking up: the order goes back to the board and the shop is told. */
export async function releaseOrder(actor: Actor, orderId: string): Promise<ReleaseResult> {
  return db.$transaction(async (tx): Promise<ReleaseResult> => {
    const driver = await currentDriver(tx, actor);
    const record = await tx.deliveryRecord.findUnique({ where: { orderId } });
    if (!record || record.driverId !== driver.id) throw new NotFoundError();
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { merchant: true } });
    if (order.deliveryStatus !== "DRIVER_ASSIGNED") return { ok: false, error: "WRONG_STATE" };
    await setDeliveryStatus(tx, order, "AWAITING_DRIVER", actor.id, "released by driver");
    await tx.deliveryRecord.update({ where: { id: record.id }, data: { driverId: null, assignedAt: null, rocketRiderPercent: null, rocketShareCents: null } });
    await notifyInTx(tx, { userId: order.merchant.ownerId, type: "DELIVERY_FAILED", title: "السائق تراجع عن الطلب", body: `السائق تراجع عن توصيل الطلب رقم ${order.number} وعاد الطلب لقائمة السائقين.`, data: { orderId }, dedupeKey: `board-released:${orderId}:${Date.now()}` });
    await writeAudit({ actorId: actor.id, action: "DELIVERY_RELEASED", entityType: "Order", entityId: orderId }, tx);
    // The other shops of the same customer order that this driver has not picked up yet go back with it.
    if (order.parentOrderId) {
      const held = await tx.deliveryRecord.findMany({ where: { driverId: driver.id, order: { parentOrderId: order.parentOrderId, id: { not: order.id }, deliveryStatus: "DRIVER_ASSIGNED" } }, select: { id: true, orderId: true } });
      for (const h of held) {
        const sib = await tx.order.findUniqueOrThrow({ where: { id: h.orderId }, include: { merchant: true } });
        await setDeliveryStatus(tx, sib, "AWAITING_DRIVER", actor.id, "released by driver with its sibling");
        await tx.deliveryRecord.update({ where: { id: h.id }, data: { driverId: null, assignedAt: null, rocketRiderPercent: null, rocketShareCents: null } });
        await notifyInTx(tx, { userId: sib.merchant.ownerId, type: "DELIVERY_FAILED", title: "السائق تراجع عن الطلب", body: `السائق تراجع عن توصيل الطلب رقم ${sib.number} وعاد الطلب لقائمة السائقين.`, data: { orderId: sib.id }, dedupeKey: `board-released:${sib.id}:${Date.now()}` });
      }
    }
    return { ok: true };
  });
}
