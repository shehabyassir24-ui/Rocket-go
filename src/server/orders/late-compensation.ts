import "server-only";
import { promisedMinutes, type LatLng } from "@/lib/eta";
import { getSetting } from "@/lib/settings";
import { applyStarMove } from "@/server/stars/ledger";
import { notifyInTx } from "@/server/notifications/service";
import type { Tx } from "@/server/orders/lifecycle";

// "اتأخرنا عليك؟ ليك تعويض": the most common complaint about delivery apps is late orders with no apology and no
// compensation unless the customer fights support. Here it is automatic: when an order is delivered later than the
// latest time the customer could have expected at acceptance (plus a grace period), the customer gets points and an
// apology, once per sub-order. Platform points only: the shop's money is not touched.

const key = (orderId: string) => `late-compensation:${orderId}`;

function pt(lat: unknown, lng: unknown): LatLng | null {
  return typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;
}

export interface LateCheck { promisedMinutes: number; actualMinutes: number; late: boolean }

/** Pure: whether a delivery came late, given the promise, the actual time and the grace period (minutes). */
export function isLate(promised: number, actual: number, grace: number): boolean {
  return actual > promised + grace;
}

export async function compensateIfLate(
  tx: Tx,
  order: { id: string; number: number; customerId: string; approvedAt: Date | null; addressSnap: unknown; parentOrderId: string | null; merchant: { lat: number | null; lng: number | null; prepMinutes: number | null } },
  driverId: string,
  deliveredAt: Date,
  actorId: string,
): Promise<LateCheck | null> {
  if (!order.approvedAt) return null;
  const [points, grace] = await Promise.all([getSetting("points.late_compensation"), getSetting("points.late_grace_minutes")]);
  if (!points || points <= 0) return null;
  // Other shops of the same checkout carried by the same driver were stops on the way: they stretch the promise.
  const extraStops = order.parentOrderId
    ? await tx.deliveryRecord.count({ where: { driverId, orderId: { not: order.id }, order: { parentOrderId: order.parentOrderId } } })
    : 0;
  const snap = (order.addressSnap ?? null) as { lat?: unknown; lng?: unknown } | null;
  const promised = promisedMinutes({ prepMinutes: order.merchant.prepMinutes, shop: pt(order.merchant.lat, order.merchant.lng), destination: pt(snap?.lat, snap?.lng), extraStops });
  const actual = Math.round((deliveredAt.getTime() - order.approvedAt.getTime()) / 60_000);
  const late = isLate(promised, actual, grace ?? 0);
  if (late) {
    const got = await applyStarMove(tx, { userId: order.customerId, amount: points, reason: "LATE_COMPENSATION", actorId, idempotencyKey: key(order.id), note: `late by ${actual - promised} min` });
    if (got.applied) {
      await notifyInTx(tx, {
        userId: order.customerId,
        type: "POINTS_EARNED",
        title: `آسفين على التأخير 🙏 خد ${points} نقطة`,
        body: `الطلب رقم ${order.number} وصل متأخر عن الوقت اللي وعدناك بيه، فضفنالك ${points} نقطة تعويض من غير ما تطلب. استبدلها بتوصيل مجاني أو خصم.`,
        data: { orderId: order.id },
        dedupeKey: key(order.id),
      });
    }
  }
  return { promisedMinutes: promised, actualMinutes: actual, late };
}
