import "server-only";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { notifyInTx } from "@/server/notifications/service";

/**
 * Chat between the customer and the shop about ONE sub-order. Only those two take part; an admin with orders.view
 * may read it (disputes). Messages are plain text. The conversation stays readable forever, and open for new messages
 * until a few days after the order is closed (delivered, cancelled or rejected).
 */

export const MAX_MESSAGE = 1000;
const OPEN_AFTER_CLOSE_MS = 3 * 86_400_000;
const CLOSED = new Set(["DELIVERED", "CANCELLED", "REJECTED"]);

export interface ChatMessage {
  id: string;
  body: string;
  mine: boolean;
  senderRole: Role;
  createdAt: string;
  read: boolean;
}

export interface ChatThread {
  messages: ChatMessage[];
  canSend: boolean;
  /** Who the signed-in person is talking to, for the header ("المحل" / customer's first name). */
  otherName: string;
}

type Side = "CUSTOMER" | "MERCHANT" | "ADMIN";

async function loadParticipants(actor: Actor, orderId: string) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { id: true, number: true, customerId: true, orderStatus: true, updatedAt: true, customer: { select: { name: true } }, merchant: { select: { ownerId: true, name: true } } },
  });
  if (!order) throw new NotFoundError();
  let side: Side;
  if (actor.role === "CUSTOMER" && order.customerId === actor.id) side = "CUSTOMER";
  else if (actor.role === "MERCHANT" && order.merchant.ownerId === actor.id) side = "MERCHANT";
  else if (hasPermission(actor, "orders.view")) side = "ADMIN";
  else throw new NotFoundError(); // someone else's order looks missing
  return { order, side };
}

function isOpen(order: { orderStatus: string; updatedAt: Date }): boolean {
  return !CLOSED.has(order.orderStatus) || Date.now() - order.updatedAt.getTime() < OPEN_AFTER_CLOSE_MS;
}

/** The conversation, oldest first. Opening it marks the other side's messages as read. */
export async function getThread(actor: Actor, orderId: string): Promise<ChatThread> {
  const { order, side } = await loadParticipants(actor, orderId);
  const rows = await db.orderMessage.findMany({ where: { orderId }, orderBy: { createdAt: "asc" }, take: 500, select: { id: true, body: true, senderId: true, senderRole: true, createdAt: true, readAt: true } });
  if (side !== "ADMIN") {
    const unread = rows.filter((m) => m.senderId !== actor.id && m.readAt === null).map((m) => m.id);
    if (unread.length) await db.orderMessage.updateMany({ where: { id: { in: unread } }, data: { readAt: new Date() } });
  }
  const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
  return {
    messages: rows.map((m) => ({ id: m.id, body: m.body, mine: m.senderId === actor.id, senderRole: m.senderRole, createdAt: m.createdAt.toISOString(), read: m.readAt !== null })),
    canSend: side !== "ADMIN" && isOpen(order),
    otherName: side === "CUSTOMER" ? order.merchant.name : side === "MERCHANT" ? firstName(order.customer.name) : `${order.merchant.name} ↔ ${firstName(order.customer.name)}`,
  };
}

export type SendResult = { ok: true } | { ok: false; error: "INVALID_REQUEST" | "CLOSED" | "RATE_LIMITED" };

export async function sendMessage(actor: Actor, orderId: string, text: string): Promise<SendResult> {
  const body = typeof text === "string" ? text.trim() : "";
  if (body.length < 1 || body.length > MAX_MESSAGE) return { ok: false, error: "INVALID_REQUEST" };
  const { order, side } = await loadParticipants(actor, orderId);
  if (side === "ADMIN") throw new AuthorizationError();
  if (!isOpen(order)) return { ok: false, error: "CLOSED" };
  if (!(await consumeRateLimit(`chat:${actor.id}`, 30, 60))) return { ok: false, error: "RATE_LIMITED" };
  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.orderMessage.create({ data: { orderId, senderId: actor.id, senderRole: actor.role, body } });
    const to = side === "CUSTOMER" ? order.merchant.ownerId : order.customerId;
    const preview = body.length > 80 ? `${body.slice(0, 80)}…` : body;
    // At most one notification per conversation every 5 minutes, so a back-and-forth does not flood the bell.
    const bucket = Math.floor(now.getTime() / 300_000);
    await notifyInTx(tx, {
      userId: to,
      type: "ORDER_MESSAGE",
      title: side === "CUSTOMER" ? `رسالة من العميل · طلب ${order.number}` : `رسالة من ${order.merchant.name}`,
      body: preview,
      data: { orderId },
      dedupeKey: `chat:${orderId}:${to}:${bucket}`,
    });
  });
  return { ok: true };
}

/** Unread messages per order for the signed-in person (for badges in order lists). */
export async function unreadCounts(actor: Actor, orderIds: string[]): Promise<Map<string, number>> {
  if (orderIds.length === 0 || (actor.role !== "CUSTOMER" && actor.role !== "MERCHANT")) return new Map();
  const scope = actor.role === "CUSTOMER" ? { customerId: actor.id } : { merchant: { ownerId: actor.id } };
  const rows = await db.orderMessage.groupBy({
    by: ["orderId"],
    where: { orderId: { in: orderIds }, readAt: null, senderId: { not: actor.id }, order: scope },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.orderId, r._count._all]));
}
