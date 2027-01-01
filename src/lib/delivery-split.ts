import { applyBasisPoints } from "@/lib/money";

/** A null rate means no contract; free-delivery promotions require manual review. */
export function deliverySplit(feeCents: number, riderPercent: number | null, rewardKind: string | null) {
  if (riderPercent === null || rewardKind === "FREE_DELIVERY") return { rocketRiderPercent: riderPercent, rocketShareCents: null };
  const riderCents = applyBasisPoints(feeCents, riderPercent * 100);
  return { rocketRiderPercent: riderPercent, rocketShareCents: feeCents - riderCents };
}

export function settlementReady(record: { rocketShareCents: number | null; rocketSettledAt: Date | null; deliveredAt: Date | null; collectedAt: Date | null; collectionStatus: string; orderStatus: string; deliveryStatus: string }) {
  return record.rocketShareCents !== null && record.rocketShareCents > 0 && record.rocketSettledAt === null &&
    record.deliveredAt !== null && record.collectedAt !== null && record.collectionStatus === "COLLECTED" &&
    record.orderStatus === "DELIVERED" && record.deliveryStatus === "DELIVERED";
}
