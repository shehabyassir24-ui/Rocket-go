import "server-only";
import { getSetting } from "@/lib/settings";
import { applyStarMove, getStarBalance } from "@/server/stars/ledger";
import { notifyInTx } from "@/server/notifications/service";
import type { Tx } from "@/server/orders/lifecycle";
import { settleReferralOnDelivery } from "@/server/referrals/service";

// Customer points. They live in the same audited ledger as the merchant balance (one account per user),
// with their own reasons, so every point earned, spent or returned is traceable to an order.
//
// Earn: N points per delivered sub-order whose products reach the minimum value.
// Spend at checkout: free delivery on one shop, or a fixed discount on its products.
// The shop gets the reward's value back as balance credit when the order is delivered (the platform pays for it).

export type RewardKind = "FREE_DELIVERY" | "DISCOUNT";

export interface PointsRewardOption {
  kind: RewardKind;
  cost: number;
  /** For DISCOUNT: the fixed value in cents. For FREE_DELIVERY: the delivery fee of the chosen shop (known at checkout). */
  valueCents: number | null;
  available: boolean;
}

export interface PointsSummary {
  balance: number;
  perOrder: number;
  minOrderEgp: number;
  options: PointsRewardOption[];
}

export async function pointsRules(client?: Tx) {
  const [perOrder, minOrderEgp, freeDeliveryCost, discountCost, discountEgp] = await Promise.all([
    getSetting("points.per_order", client),
    getSetting("points.min_order_egp", client),
    getSetting("points.free_delivery_cost", client),
    getSetting("points.discount_cost", client),
    getSetting("points.discount_egp", client),
  ]);
  return { perOrder, minOrderEgp, freeDeliveryCost, discountCost, discountCents: discountEgp * 100 };
}

export async function pointsSummary(tx: Tx, userId: string): Promise<PointsSummary> {
  const [balance, rules] = await Promise.all([getStarBalance(tx, userId), pointsRules(tx)]);
  return {
    balance,
    perOrder: rules.perOrder,
    minOrderEgp: rules.minOrderEgp,
    options: [
      { kind: "FREE_DELIVERY", cost: rules.freeDeliveryCost, valueCents: null, available: balance >= rules.freeDeliveryCost },
      { kind: "DISCOUNT", cost: rules.discountCost, valueCents: rules.discountCents, available: balance >= rules.discountCost },
    ],
  };
}

interface OrderForPoints {
  id: string;
  number: string | number;
  customerId: string;
  subtotalCents: number;
  discountCents: number;
  rewardKind: string | null;
  rewardPoints: number;
  merchant: { ownerId: string };
}

/** Delivered: the customer earns points, and a shop that honoured a points reward is credited its value. Both once. */
export async function settlePointsOnDelivery(tx: Tx, order: OrderForPoints, actorId: string): Promise<void> {
  const rules = await pointsRules(tx);
  const qualifies = order.subtotalCents >= rules.minOrderEgp * 100;
  if (rules.perOrder > 0 && qualifies) {
    const earned = await applyStarMove(tx, { userId: order.customerId, amount: rules.perOrder, reason: "POINTS_EARNED", orderId: order.id, actorId, idempotencyKey: `points-earned:${order.id}`, note: `order ${order.number}` });
    if (earned.applied) {
      await notifyInTx(tx, { userId: order.customerId, type: "POINTS_EARNED", title: `كسبت ${rules.perOrder} نقطة`, body: `اتضافت ${rules.perOrder} نقطة لرصيدك على الطلب رقم ${order.number}. اجمع نقاط واستبدلها بتوصيل مجاني أو خصم.`, data: { orderId: order.id }, dedupeKey: `points-earned:${order.id}` });
    }
  }
  if (qualifies) await settleReferralOnDelivery(tx, order, actorId); // a friend's invite pays out on the first qualifying order
  if (order.rewardKind && order.discountCents > 0) {
    const credit = Math.round(order.discountCents / 100);
    if (credit > 0) {
      await applyStarMove(tx, { userId: order.merchant.ownerId, amount: credit, reason: "REWARD_COMPENSATION", orderId: order.id, actorId, idempotencyKey: `reward-comp:${order.id}`, note: `${order.rewardKind} on order ${order.number}` });
    }
  }
}

/** Cancelled or rejected: the points the customer spent on this sub-order come back, once. */
export async function returnPointsOnCancel(tx: Tx, order: OrderForPoints, actorId: string): Promise<void> {
  if (order.rewardPoints <= 0) return;
  await applyStarMove(tx, { userId: order.customerId, amount: order.rewardPoints, reason: "POINTS_RETURNED", orderId: order.id, actorId, idempotencyKey: `points-returned:${order.id}`, note: `order ${order.number}` });
}
