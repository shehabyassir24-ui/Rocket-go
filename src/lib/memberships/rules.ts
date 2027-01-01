// Merchant membership catalog defaults (seed values) and tier rules. Pure.
export type TierName = "REGULAR" | "BUSINESS";

export interface MembershipPlanDefinition {
  code: "plus" | "premium" | "plus_yearly" | "premium_yearly";
  nameAr: string;
  priceCents: number;
  tier: TierName;
  durationDays: number;
}

// Subscription model: a shop is listed only while subscribed. Basic 99 EGP / Premium 198 EGP a month,
// or yearly for the price of ten months (two months free).
// Premium = shown first with a "featured" badge and more free offers a month. No commission on either.
export const DEFAULT_MEMBERSHIP_PLANS: readonly MembershipPlanDefinition[] = [
  { code: "plus", nameAr: "الباقة الأساسية", priceCents: 9900, tier: "REGULAR", durationDays: 30 },
  { code: "premium", nameAr: "الباقة المميزة", priceCents: 19800, tier: "BUSINESS", durationDays: 30 },
  { code: "plus_yearly", nameAr: "الأساسية السنوية (شهرين هدية)", priceCents: 99000, tier: "REGULAR", durationDays: 365 },
  { code: "premium_yearly", nameAr: "المميزة السنوية (شهرين هدية)", priceCents: 198000, tier: "BUSINESS", durationDays: 365 },
];

/** A newly approved shop gets this many free days on the basic plan. */
export const TRIAL_DAYS = 30;
const TRIAL_MS = TRIAL_DAYS * 86_400_000;

/** An active shop's introductory fee waiver, separate from the renewable subscription. */
export function isFreeTrialAt(membership: { trialEndsAt: Date | null; expiresAt: Date } | null | undefined, at = new Date()): boolean {
  if (!membership?.trialEndsAt) return false;
  const time = at.getTime();
  const end = membership.trialEndsAt.getTime();
  return time >= end - TRIAL_MS && time < end && time < membership.expiresAt.getTime();
}

const RANK: Record<TierName, number> = { REGULAR: 0, BUSINESS: 1 };

/** A shop with an active higher tier may not buy a lower one: that would silently cut its remaining Premium time. */
export function canBuyTier(activeTier: TierName | null, wantedTier: TierName): boolean {
  return activeTier === null || RANK[wantedTier] >= RANK[activeTier];
}

/** The tier a shop falls back to when its paid time ends. */
export const FALLBACK_TIER: TierName = "REGULAR";
