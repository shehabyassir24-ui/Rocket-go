import "server-only";
import { hasDriverCapacity, lockTrip } from "./driver-capacity";
import { siblingDriverId } from "./shared-driver";
import { randomInt, timingSafeEqual } from "node:crypto";
import { consumeRateLimit } from "@/lib/rate-limit";
import { compensateIfLate } from "@/server/orders/late-compensation";
import { settlePointsOnDelivery } from "@/server/points/service";
import type { DeliveryStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { notifyInTx } from "@/server/notifications/service";
import { grantMultiStopBonus } from "@/server/orders/multi-stop-bonus";
import { fail, moveStatus, run, type LifecycleResult, type OrderRow, type Tx } from "@/server/orders/lifecycle";

/** Order stages in which a driver can be given the order (it is accepted, paid and not yet delivered). */
const ASSIGNABLE_ORDER = ["APPROVED", "PREPARING", "READY", "OUT_FOR_DELIVERY"] as const;
/** Delivery stages from which (re)assignment is allowed: nothing is on the road, or the last attempt failed. */
const REASSIGNABLE: readonly DeliveryStatus[] = ["NOT_STARTED", "AWAITING_DRIVER", "DRIVER_ASSIGNED", "FAILED"];

export async function setDeliveryStatus(tx: Tx, order: OrderRow, to: DeliveryStatus, actorId: string, note: string | null): Promise<void> {
  const changed = await tx.order.updateMany({ where: { id: order.id, deliveryStatus: order.deliveryStatus }, data: { deliveryStatus: to } });
  if (changed.count !== 1) fail("CONFLICT");
  await tx.orderEvent.create({ data: { orderId: order.id, field: "deliveryStatus", fromValue: order.deliveryStatus, toValue: to, actorId, note } });
}

/** The shop owner gives the order to one of ITS OWN active drivers. A driver of another shop is refused. */
export async function assignDriver(actor: Actor, orderId: string, driverId: string): Promise<LifecycleResult> {
  return run(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { merchant: true } });
    if (!order || actor.role !== "MERCHANT" || order.merchant.ownerId !== actor.id) throw new NotFoundError();
    if (!(ASSIGNABLE_ORDER as readonly string[]).includes(order.orderStatus) || order.paymentStatus !== "CONFIRMED") fail("WRONG_STATE");
    if (!REASSIGNABLE.includes(order.deliveryStatus)) fail("WRONG_STATE");
    await lockTrip(tx, order.parentOrderId);
    const holder = await siblingDriverId(tx, order);
    if (holder && holder !== driverId) fail("DRIVER_NOT_AVAILABLE");
    if (!await hasDriverCapacity(tx, driverId, order.customerId)) fail("DRIVER_NOT_AVAILABLE");
    const driver = await tx.driver.findUnique({ where: { id: driverId }, include: { user: true } });
    if (!driver || driver.merchantId !== order.merchantId || !driver.isActive || driver.user.status !== "ACTIVE") fail("DRIVER_NOT_AVAILABLE");
    const now = new Date();
    await tx.deliveryRecord.upsert({
      where: { orderId },
      create: { orderId, driverId, feeExpectedCents: order.deliveryFeeCents, assignedAt: now },
      update: { driverId: driver!.id, assignedAt: now, pickedUpAt: null, deliveredAt: null, rocketRiderPercent: null, rocketShareCents: null },
    });
    await setDeliveryStatus(tx, order, "DRIVER_ASSIGNED", actor.id, `driver ${driverId}`);
    await notifyInTx(tx, { userId: driver!.userId, type: "DELIVERY_ASSIGNED", title: "طلب توصيل جديد", body: `تم إسناد الطلب رقم ${order.number} إليك.`, data: { orderId }, dedupeKey: `delivery-assigned:${orderId}:${driverId}:${now.getTime()}` });
    await writeAudit({ actorId: actor.id, action: "DELIVERY_ASSIGNED", entityType: "Order", entityId: orderId, after: { driverId } }, tx);
  });
}

async function loadMyDelivery(tx: Tx, actor: Actor, orderId: string) {
  if (actor.role !== "DRIVER") throw new AuthorizationError();
  const driver = await tx.driver.findUnique({ where: { userId: actor.id } });
  if (!driver || !driver.isActive) throw new AuthorizationError();
  const record = await tx.deliveryRecord.findUnique({ where: { orderId } });
  if (!record || record.driverId !== driver.id) throw new NotFoundError(); // another driver's order looks missing
  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { merchant: true } });
  return { driver, record, order };
}

/** The driver collected the order from the shop. The order becomes OUT_FOR_DELIVERY (once). */
export async function pickUp(actor: Actor, orderId: string): Promise<LifecycleResult> {
  return run(async (tx) => {
    const { record, order } = await loadMyDelivery(tx, actor, orderId);
    if (order.deliveryStatus !== "DRIVER_ASSIGNED") fail("WRONG_STATE");
    if (order.orderStatus === "READY") await moveStatus(tx, order, "OUT_FOR_DELIVERY", actor.id, "picked up by driver");
    else if (order.orderStatus !== "OUT_FOR_DELIVERY") fail("WRONG_STATE"); // the shop has not finished preparing it
    await setDeliveryStatus(tx, order, "PICKED_UP", actor.id, null);
    const handoffCode = newHandoffCode();
    await tx.deliveryRecord.update({ where: { id: record.id }, data: { pickedUpAt: new Date(), handoffCode } });
    await notifyInTx(tx, { userId: order.customerId, type: "ORDER_OUT_FOR_DELIVERY", title: "طلبك في الطريق", body: `خرج الطلب رقم ${order.number} للتوصيل. كود الاستلام: ${handoffCode}، قوله للسائق بس لما تستلم الطلب في إيدك.`, data: { orderId }, dedupeKey: `order-OUT_FOR_DELIVERY:${orderId}` });
    await writeAudit({ actorId: actor.id, action: "DELIVERY_PICKED_UP", entityType: "Order", entityId: orderId }, tx);
  });
}

/** 4 digits, never starting with 0 (easy to say over the door). */
export function newHandoffCode(): string {
  return String(randomInt(1000, 10_000));
}

function sameCode(expected: string | null, given: string): boolean {
  if (!expected || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(given));
}

/** Wrong handoff codes allowed per order per hour before the driver is blocked from trying (stops guessing). */
const HANDOFF_ATTEMPTS = 5;

export interface DeliverInput {
  /** The code the customer reads to the driver at the door. Without it the order cannot be marked delivered. */
  code?: string;
  feeCollected: boolean;
  /** Required when the fee was not collected (what happened). */
  note?: string;
}

/** Delivered. The delivery fee is paid in cash to the driver: it is recorded as COLLECTED, or as an EXCEPTION with a note. */
export async function deliver(actor: Actor, orderId: string, input: DeliverInput): Promise<LifecycleResult> {
  const note = input.note?.trim() ?? "";
  const code = typeof input.code === "string" ? input.code.replace(/\D/g, "") : "";
  if (typeof input.feeCollected !== "boolean" || note.length > 300 || (!input.feeCollected && note.length < 3)) return { ok: false, error: "INVALID_REQUEST" };
  if (code.length !== 4) return { ok: false, error: "HANDOFF_CODE_REQUIRED" };
  const check = await db.deliveryRecord.findUnique({ where: { orderId }, select: { handoffCode: true, driver: { select: { userId: true } } } });
  if (check?.handoffCode && check.driver?.userId === actor.id && !sameCode(check.handoffCode, code)) {
    // Only the assigned driver gets told the code is wrong (anyone else gets "not found" from run() below), and
    // only a few tries per hour, so the code cannot be guessed. Counted outside the transaction so it sticks.
    if (!(await consumeRateLimit(`handoff:${orderId}`, HANDOFF_ATTEMPTS, 3600))) return { ok: false, error: "RATE_LIMITED" };
    return { ok: false, error: "HANDOFF_CODE_WRONG" };
  }
  return run(async (tx) => {
    const { driver, record, order } = await loadMyDelivery(tx, actor, orderId);
    if (order.deliveryStatus !== "PICKED_UP" || order.orderStatus !== "OUT_FOR_DELIVERY") fail("WRONG_STATE");
    if (record.handoffCode && !sameCode(record.handoffCode, code)) fail("HANDOFF_CODE_WRONG");
    const now = new Date();
    await moveStatus(tx, order, "DELIVERED", actor.id, null);
    await setDeliveryStatus(tx, order, "DELIVERED", actor.id, null);
    await settlePointsOnDelivery(tx, order, actor.id);
    await tx.deliveryRecord.update({
      where: { id: record.id },
      data: input.feeCollected ? { deliveredAt: now, collectionStatus: "COLLECTED", collectedAt: now } : { deliveredAt: now, collectionStatus: "EXCEPTION", exceptionNote: note },
    });
    await notifyInTx(tx, { userId: order.customerId, type: "ORDER_DELIVERED", title: "تم توصيل طلبك", body: `تم توصيل الطلب رقم ${order.number}.`, data: { orderId }, dedupeKey: `order-DELIVERED:${orderId}` });
    const lateness = await compensateIfLate(tx, order, driver.id, now, actor.id);
    await writeAudit({ actorId: actor.id, action: "DELIVERY_DELIVERED", entityType: "Order", entityId: orderId, after: { feeCollected: input.feeCollected, handoffConfirmed: true, ...(lateness ? { late: lateness.late, promisedMinutes: lateness.promisedMinutes, actualMinutes: lateness.actualMinutes } : {}) } }, tx);
    await grantMultiStopBonus(tx, { parentOrderId: order.parentOrderId, driverId: driver.id, driverUserId: actor.id, actorId: actor.id });
  });
}

/** The driver could not deliver. The shop is told and can give the order to a driver again (or cancel by agreement). */
export async function reportFailure(actor: Actor, orderId: string, reason: string): Promise<LifecycleResult> {
  const clean = typeof reason === "string" ? reason.trim() : "";
  if (clean.length < 3 || clean.length > 300) return { ok: false, error: "INVALID_REQUEST" };
  return run(async (tx) => {
    const { order } = await loadMyDelivery(tx, actor, orderId);
    if (order.deliveryStatus !== "DRIVER_ASSIGNED" && order.deliveryStatus !== "PICKED_UP") fail("WRONG_STATE");
    await setDeliveryStatus(tx, order, "FAILED", actor.id, clean);
    await notifyInTx(tx, { userId: order.merchant.ownerId, type: "DELIVERY_FAILED", title: "تعذّر التوصيل", body: `أبلغ السائق بتعذر توصيل الطلب رقم ${order.number}: ${clean}.`, data: { orderId }, dedupeKey: `delivery-failed:${orderId}:${Date.now()}` });
    await writeAudit({ actorId: actor.id, action: "DELIVERY_FAILED", entityType: "Order", entityId: orderId, after: { reason: clean } }, tx);
  });
}

/** A driver's own deliveries (assigned to them). Customer contact and address are shown only for these. */
export async function listMyDeliveries(actor: Actor, scope: "ACTIVE" | "HISTORY") {
  if (actor.role !== "DRIVER") throw new AuthorizationError();
  const driver = await db.driver.findUnique({ where: { userId: actor.id } });
  if (!driver || !driver.isActive) return [];
  const rows = await db.deliveryRecord.findMany({
    where: { driverId: driver.id, order: { deliveryStatus: scope === "ACTIVE" ? { in: ["DRIVER_ASSIGNED", "PICKED_UP", "OUT_FOR_DELIVERY"] } : { in: ["DELIVERED", "FAILED"] } } },
    orderBy: { assignedAt: "desc" },
    take: 50,
    include: { order: { select: { id: true, number: true, orderStatus: true, deliveryStatus: true, totalCents: true, deliveryFeeCents: true, addressSnap: true, merchant: { select: { name: true, address: true, lat: true, lng: true } }, customer: { select: { name: true, phone: true } } } } },
  });
  return rows.map((r) => ({
    orderId: r.orderId,
    number: r.order.number,
    shop: r.order.merchant.name,
    shopPlace: { address: r.order.merchant.address, lat: r.order.merchant.lat, lng: r.order.merchant.lng },
    orderStatus: r.order.orderStatus,
    deliveryStatus: r.order.deliveryStatus,
    feeToCollectCents: r.feeExpectedCents,
    rocketShareCents: r.rocketShareCents,
    rocketSettledAt: r.rocketSettledAt,
    collectionStatus: r.collectionStatus,
    address: r.order.addressSnap,
    customer: { name: r.order.customer.name, phone: r.order.customer.phone },
    assignedAt: r.assignedAt,
    deliveredAt: r.deliveredAt,
  }));
}
