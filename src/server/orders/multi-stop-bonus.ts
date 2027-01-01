import "server-only";
import { getSetting } from "@/lib/settings";
import { writeAudit } from "@/lib/audit";
import { applyStarMove } from "@/server/stars/ledger";
import { notifyInTx } from "@/server/notifications/service";
import type { Tx } from "@/server/orders/lifecycle";

/** Stars per extra shop, as set by the admin (0 = no bonus). */
export async function multiStopBonusPerShop(client?: Tx): Promise<number> {
  return (await getSetting("stars.driver_multi_stop_bonus", client)) ?? 0;
}

/**
 * A driver who carried a multi-shop order earns a bonus once EVERY shop of that order they carried is delivered:
 * (shops − 1) × the per-shop setting. Granted once per order and driver (ledger idempotency key).
 */
export async function grantMultiStopBonus(tx: Tx, input: { parentOrderId: string | null; driverId: string; driverUserId: string; actorId: string }): Promise<number> {
  if (!input.parentOrderId) return 0;
  const perShop = await multiStopBonusPerShop(tx);
  if (perShop <= 0) return 0;
  const legs = await tx.order.findMany({ where: { parentOrderId: input.parentOrderId, delivery: { driverId: input.driverId } }, select: { id: true, number: true, deliveryStatus: true } });
  if (legs.length < 2 || legs.some((l) => l.deliveryStatus !== "DELIVERED")) return 0;
  const amount = (legs.length - 1) * perShop;
  const result = await applyStarMove(tx, {
    userId: input.driverUserId,
    amount,
    reason: "DELIVERY_BONUS",
    actorId: input.actorId,
    note: `multi-stop ${legs.length} shops`,
    idempotencyKey: `multistop:${input.parentOrderId}:${input.driverId}`,
  });
  if (!result.applied) return 0;
  await notifyInTx(tx, {
    userId: input.driverUserId,
    type: "DELIVERY_BONUS",
    title: "مكافأة رحلة متعددة",
    body: `كسبت ${amount} نجمة مكافأة لأنك وصّلت طلب من ${legs.length} محلات في رحلة واحدة.`,
    data: { parentOrderId: input.parentOrderId },
    dedupeKey: `multistop-bonus:${input.parentOrderId}:${input.driverId}`,
  });
  await writeAudit({ actorId: input.actorId, action: "DELIVERY_MULTI_STOP_BONUS", entityType: "ParentOrder", entityId: input.parentOrderId, after: { driverId: input.driverId, shops: legs.length, stars: amount } }, tx);
  return amount;
}
