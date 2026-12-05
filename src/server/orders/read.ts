import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { NotFoundError } from "@/server/errors";

// Public shape of a suborder. The receipt storage key and internal flags are deliberately NOT included.
const orderSelect = {
  id: true,
  number: true,
  parentOrderId: true,
  merchantId: true,
  orderStatus: true,
  paymentStatus: true,
  refundStatus: true,
  deliveryStatus: true,
  subtotalCents: true,
  deliveryFeeCents: true,
  totalCents: true,
  addressSnap: true,
  cancelReason: true,
  createdAt: true,
  items: { select: { productId: true, nameSnapshot: true, unitPriceCents: true, unitDiscountCents: true, discountCents: true, offerId: true, quantity: true, lineTotalCents: true } },
  delivery: { select: { handoffCode: true, driver: { select: { user: { select: { name: true } } } } } },
  payments: { select: { id: true, method: true, referenceNo: true, amountCents: true, submittedAt: true, confirmedAt: true, rejectedReason: true } },
} satisfies Prisma.OrderSelect;

/** Rows an actor may see. Customers see their own, shop owners their shop's, admins with orders.view all. */
function visibility(actor: Actor): Prisma.OrderWhereInput {
  if (actor.role === "CUSTOMER") return { customerId: actor.id };
  if (actor.role === "MERCHANT") return { merchant: { ownerId: actor.id } };
  if (hasPermission(actor, "orders.view")) return {};
  return { id: "__none__" };
}

type OrderRowRaw = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

/** The driver's name is shared with the customer, the shop and admins once a driver holds the order (nothing else about the driver). */
/**
 * The handoff code is shown ONLY to the customer, and only while the order is on its way: the customer reads it to the
 * driver at the door, which proves the order reached them (shops, drivers and admins never see it).
 */
function withDriverName({ delivery, ...order }: OrderRowRaw, actor?: Actor) {
  const onTheWay = order.deliveryStatus === "PICKED_UP" || order.deliveryStatus === "OUT_FOR_DELIVERY";
  const handoffCode = actor?.role === "CUSTOMER" && onTheWay ? (delivery?.handoffCode ?? null) : null;
  return { ...order, driverName: delivery?.driver?.user.name ?? null, handoffCode };
}

export async function getOrderForActor(actor: Actor, orderId: string) {
  const order = await db.order.findFirst({ where: { id: orderId, ...visibility(actor) }, select: orderSelect });
  if (!order) throw new NotFoundError();
  return withDriverName(order, actor);
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Newest first, cursor = id of the last row of the previous page. */
export async function listOrdersForActor(actor: Actor, opts: { cursor?: string; limit?: number; status?: string; statuses?: string[] } = {}): Promise<Page<Awaited<ReturnType<typeof getOrderForActor>>>> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const rows = await db.order.findMany({
    where: { ...visibility(actor), ...(opts.status ? { orderStatus: opts.status as never } : opts.statuses ? { orderStatus: { in: opts.statuses as never[] } } : {}) },
    select: orderSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });
  const items = rows.slice(0, limit).map((r) => withDriverName(r, actor));
  return { items, nextCursor: rows.length > limit ? (items[items.length - 1]?.id ?? null) : null };
}
