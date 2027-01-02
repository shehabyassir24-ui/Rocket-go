import "server-only";
import { hasDriverCapacity } from "./driver-capacity";
import type { Prisma } from "@prisma/client";
import { deliverySplit } from "@/lib/delivery-split";
import { writeAudit } from "@/lib/audit";
import { notifyInTx } from "@/server/notifications/service";

/**
 * One customer order from several shops is carried by ONE driver: the driver who takes any of its shops also takes
 * the others. Shops accept at different times, so a shop that accepts after a driver already holds a sibling is
 * joined to that same driver here (inside the accepting transaction).
 */

type Tx = Prisma.TransactionClient;

/** A sibling is "held" while its driver has not delivered it yet. */
const HELD = ["DRIVER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"] as const;
/** Delivery states an order can be joined from (nobody carries it yet). */
const FREE = ["NOT_STARTED", "AWAITING_DRIVER"] as const;

/** The driver already carrying another shop of the same customer order, if any. */
export async function siblingDriverId(tx: Tx, order: { id: string; parentOrderId: string | null }): Promise<string | null> {
  if (!order.parentOrderId) return null;
  const sibling = await tx.deliveryRecord.findFirst({
    where: { driverId: { not: null }, order: { parentOrderId: order.parentOrderId, id: { not: order.id }, deliveryStatus: { in: [...HELD] } } },
    orderBy: { assignedAt: "asc" },
    select: { driverId: true },
  });
  return sibling?.driverId ?? null;
}

/** Called once a shop accepted (and payment is confirmed): give the order to the driver of its siblings, if one holds them. */
export async function joinSiblingDriver(tx: Tx, orderId: string, actorId: string): Promise<boolean> {
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { id: true, number: true, parentOrderId: true, deliveryStatus: true, paymentStatus: true, deliveryFeeCents: true, rewardKind: true, customerId: true, merchant: { select: { ownerId: true, name: true } } } });
  if (order.paymentStatus !== "CONFIRMED" || !(FREE as readonly string[]).includes(order.deliveryStatus)) return false;
  const driverId = await siblingDriverId(tx, order);
  if (!driverId || !await hasDriverCapacity(tx, driverId, order.customerId)) return false;
  const sibling = await tx.deliveryRecord.findFirst({ where: { driverId, order: { parentOrderId: order.parentOrderId, id: { not: orderId }, deliveryStatus: { in: [...HELD] } } }, orderBy: { assignedAt: "asc" }, select: { rocketRiderPercent: true } });
  if (!sibling) return false;
  const split = deliverySplit(order.deliveryFeeCents, sibling?.rocketRiderPercent ?? null, order.rewardKind);
  const driver = await tx.driver.findUnique({ where: { id: driverId }, select: { isActive: true, userId: true, user: { select: { status: true, name: true } } } });
  if (!driver?.isActive || driver.user.status !== "ACTIVE") return false;
  const won = await tx.order.updateMany({ where: { id: order.id, deliveryStatus: order.deliveryStatus }, data: { deliveryStatus: "DRIVER_ASSIGNED" } });
  if (won.count !== 1) return false;
  const now = new Date();
  await tx.orderEvent.create({ data: { orderId: order.id, field: "deliveryStatus", fromValue: order.deliveryStatus, toValue: "DRIVER_ASSIGNED", actorId, note: `joined driver ${driverId} of the same customer order` } });
  await tx.deliveryRecord.upsert({
    where: { orderId: order.id },
    create: { orderId: order.id, driverId, feeExpectedCents: order.deliveryFeeCents, assignedAt: now, ...split },
    update: { driverId, assignedAt: now, pickedUpAt: null, deliveredAt: null, ...split },
  });
  await notifyInTx(
    tx,
    { userId: driver.userId, type: "DELIVERY_ASSIGNED", title: "محل تاني في نفس الطلب", body: `${order.merchant.name} قبل الطلب رقم ${order.number} من نفس العميل. استلمه وانت في طريقك.`, data: { orderId: order.id }, dedupeKey: `sibling-joined-driver:${order.id}:${driverId}` },
    { userId: order.merchant.ownerId, type: "DELIVERY_ASSIGNED", title: "السائق جاي يستلم", body: `السائق ${driver.user.name} بيوصّل باقي طلب العميل وهيستلم الطلب رقم ${order.number} منك كمان.`, data: { orderId: order.id }, dedupeKey: `sibling-joined-shop:${order.id}:${driverId}` },
  );
  await writeAudit({ actorId, action: "DELIVERY_JOINED_SIBLING", entityType: "Order", entityId: order.id, after: { driverId } }, tx);
  return true;
}
