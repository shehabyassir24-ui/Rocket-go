import type { MerchantTier, PrismaClient } from "@prisma/client";

/** Tests: give an approved shop a running subscription, so it is listed and can take orders (as in production). */
export async function subscribeShop(db: PrismaClient, merchantId: string, tier: MerchantTier = "REGULAR", days = 30): Promise<void> {
  const code = tier === "BUSINESS" ? "premium" : "plus";
  const plan = await db.membershipPlan.upsert({
    where: { code },
    update: {},
    create: { code, nameAr: code === "premium" ? "الباقة المميزة" : "الباقة الأساسية", priceCents: code === "premium" ? 20000 : 10000, tier, durationDays: 30 },
  });
  const expiresAt = new Date(Date.now() + days * 86_400_000);
  await db.membership.upsert({
    where: { merchantId },
    update: { planId: plan.id, grantedTier: tier, expiresAt },
    create: { merchantId, planId: plan.id, grantedTier: tier, startsAt: new Date(), expiresAt },
  });
}
