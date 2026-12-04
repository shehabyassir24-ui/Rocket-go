import type { Prisma } from "@prisma/client";

/**
 * A shop is shown to customers and can take orders only while its monthly subscription (or free first month) runs.
 * Use inside any Merchant `where`.
 */
export function subscribedMerchantWhere(now: Date = new Date()): Prisma.MerchantWhereInput {
  return { membership: { is: { expiresAt: { gt: now } } } };
}

export function isSubscribed(membership: { expiresAt: Date } | null | undefined, now: Date = new Date()): boolean {
  return !!membership && membership.expiresAt > now;
}
