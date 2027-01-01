import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { settlementReady } from "@/lib/delivery-split";
import { writeAudit } from "@/lib/audit";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { AuthorizationError } from "@/server/errors";

const qualified = {
  rocketShareCents: { not: null },
  collectionStatus: "COLLECTED",
  collectedAt: { not: null },
  deliveredAt: { not: null },
  order: { orderStatus: "DELIVERED", deliveryStatus: "DELIVERED" },
} satisfies Prisma.DeliveryRecordWhereInput;
const pending = { ...qualified, rocketShareCents: { gt: 0 }, rocketSettledAt: null } satisfies Prisma.DeliveryRecordWhereInput;
const settled = { ...qualified, rocketSettledAt: { not: null } } satisfies Prisma.DeliveryRecordWhereInput;
const exceptions = {
  rocketRiderPercent: { not: null },
  deliveredAt: { not: null },
  order: { orderStatus: "DELIVERED", deliveryStatus: "DELIVERED" },
  OR: [{ collectionStatus: "EXCEPTION" }, { rocketShareCents: null }],
} satisfies Prisma.DeliveryRecordWhereInput;

export async function deliveryFinanceOverview(actor: Actor) {
  if (!hasPermission(actor, "settlements.manage")) throw new AuthorizationError();
  const [collected, open, paid, reviewCount, rows, reviewRows, paidRows] = await Promise.all([
    db.deliveryRecord.aggregate({ where: qualified, _count: true, _sum: { feeExpectedCents: true, rocketShareCents: true } }),
    db.deliveryRecord.aggregate({ where: pending, _count: true, _sum: { rocketShareCents: true } }),
    db.deliveryRecord.aggregate({ where: settled, _count: true, _sum: { rocketShareCents: true } }),
    db.deliveryRecord.count({ where: exceptions }),
    db.deliveryRecord.findMany({ where: pending, orderBy: [{ deliveredAt: "asc" }, { id: "asc" }], take: 100,
      select: { id: true, feeExpectedCents: true, rocketShareCents: true, deliveredAt: true, order: { select: { number: true, merchant: { select: { name: true } } } }, driver: { select: { user: { select: { name: true } } } } } }),
    db.deliveryRecord.findMany({ where: exceptions, orderBy: [{ deliveredAt: "desc" }, { id: "desc" }], take: 50,
      select: { id: true, collectionStatus: true, exceptionNote: true, feeExpectedCents: true, order: { select: { number: true, rewardKind: true, merchant: { select: { name: true } } } }, driver: { select: { user: { select: { name: true } } } } } }),
    db.deliveryRecord.findMany({ where: settled, orderBy: [{ rocketSettledAt: "desc" }, { id: "desc" }], take: 100, select: { id: true, rocketShareCents: true, rocketSettledAt: true, rocketSettlementRef: true, order: { select: { number: true } }, driver: { select: { user: { select: { name: true } } } } } }),
  ]);
  return { collected, open, paid, reviewCount, rows, reviewRows, paidRows };
}

/** A manual confirmation of cash actually received, not a transfer or a charge. One confirmation per delivery. */
export async function confirmRocketReceipt(actor: Actor, deliveryId: string, ref: string) {
  if (!hasPermission(actor, "settlements.manage")) throw new AuthorizationError();
  const reference = ref.trim();
  if (!deliveryId || deliveryId.length > 64 || reference.length < 3 || reference.length > 100) return false;
  return db.$transaction(async tx => {
    const row = await tx.deliveryRecord.findFirst({ where: { ...pending, id: deliveryId }, select: { id: true, orderId: true, rocketShareCents: true, rocketSettledAt: true, collectedAt: true, deliveredAt: true, collectionStatus: true, order: { select: { orderStatus: true, deliveryStatus: true } } } });
    if (!row || !settlementReady({ ...row, ...row.order })) return false;
    const now = new Date();
    const changed = await tx.deliveryRecord.updateMany({ where: { ...pending, id: row.id }, data: { rocketSettledAt: now, rocketSettledById: actor.id, rocketSettlementRef: reference } });
    if (changed.count !== 1) return false;
    await writeAudit({ actorId: actor.id, action: "ROCKET_DELIVERY_SHARE_RECEIVED", entityType: "DeliveryRecord", entityId: row.id, after: { orderId: row.orderId, amountCents: row.rocketShareCents, reference } }, tx);
    return true;
  });
}

export async function myDeliveryEarnings(actor: Actor) {
  if (actor.role !== "DRIVER") throw new AuthorizationError();
  const own = { driver: { userId: actor.id } } satisfies Prisma.DeliveryRecordWhereInput;
  const [collected, open, paid, reviews] = await Promise.all([
    db.deliveryRecord.aggregate({ where: { ...qualified, ...own }, _count: true, _sum: { feeExpectedCents: true, rocketShareCents: true } }),
    db.deliveryRecord.aggregate({ where: { ...pending, ...own }, _count: true, _sum: { rocketShareCents: true } }),
    db.deliveryRecord.aggregate({ where: { ...settled, ...own }, _count: true, _sum: { rocketShareCents: true } }),
    db.deliveryRecord.count({ where: { ...exceptions, ...own } }),
  ]);
  return { collected, open, paid, reviews };
}
