-- New business model: merchants pay a monthly subscription (100 / 200 EGP) plus a small fee per order from their
-- prepaid balance. No commission. Customers and drivers pay nothing; customers earn points.

-- Points ledger reasons (customer points live in the same audited ledger as the merchant balance).
ALTER TYPE "StarReason" ADD VALUE 'POINTS_EARNED';
ALTER TYPE "StarReason" ADD VALUE 'POINTS_REDEEMED';
ALTER TYPE "StarReason" ADD VALUE 'POINTS_RETURNED';
ALTER TYPE "StarReason" ADD VALUE 'REWARD_COMPENSATION';

-- A points reward lowers what the customer pays on one sub-order.
ALTER TABLE "Order" ADD COLUMN "rewardKind" TEXT,
ADD COLUMN "rewardPoints" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD CONSTRAINT order_reward_valid
  CHECK ("rewardPoints" >= 0 AND ("rewardKind" IS NULL OR "rewardKind" IN ('FREE_DELIVERY', 'DISCOUNT')) AND ("discountCents" >= 0));
ALTER TABLE "ParentOrder" ADD COLUMN "discountCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ParentOrder" DROP CONSTRAINT parent_order_money_non_negative;
ALTER TABLE "ParentOrder" ADD CONSTRAINT parent_order_money_non_negative
  CHECK ("subtotalCents" >= 0 AND "deliveryFeeCents" >= 0 AND "discountCents" >= 0 AND "totalCents" = "subtotalCents" - "discountCents" + "deliveryFeeCents");

-- No commission on new orders (history keeps the old rates; orders keep the rate they were priced with).
INSERT INTO "CommissionRate" ("id", "tier", "basisPoints", "effectiveFrom", "createdById", "note")
VALUES ('rate_zero_regular_202612', 'REGULAR', 0, NOW(), 'system-migration', 'subscription model: no commission'),
       ('rate_zero_business_202612', 'BUSINESS', 0, NOW(), 'system-migration', 'subscription model: no commission');

-- Subscription prices: basic 100 EGP, premium 200 EGP a month.
UPDATE "MembershipPlan" SET "priceCents" = 10000, "nameAr" = 'الباقة الأساسية' WHERE "code" = 'plus';
UPDATE "MembershipPlan" SET "priceCents" = 20000, "nameAr" = 'الباقة المميزة' WHERE "code" = 'premium';

-- Customers and drivers no longer buy stars.
UPDATE "Plan" SET "isActive" = false WHERE "audience" IN ('CUSTOMER', 'DRIVER');

-- Every approved shop without a running subscription gets a free first month, so no shop disappears today.
INSERT INTO "Membership" ("id", "merchantId", "planId", "grantedTier", "startsAt", "expiresAt", "updatedAt")
SELECT 'trial_' || md5(m."id" || clock_timestamp()::text), m."id", p."id", 'REGULAR', NOW(), NOW() + INTERVAL '30 days', NOW()
FROM "Merchant" m CROSS JOIN (SELECT "id" FROM "MembershipPlan" WHERE "code" = 'plus') p
WHERE m."status" = 'APPROVED' AND NOT EXISTS (SELECT 1 FROM "Membership" x WHERE x."merchantId" = m."id");

UPDATE "Membership" ms SET "expiresAt" = NOW() + INTERVAL '30 days', "startsAt" = NOW(), "grantedTier" = 'REGULAR',
  "planId" = (SELECT "id" FROM "MembershipPlan" WHERE "code" = 'plus'),
  "tierRevertedAt" = NULL, "reminderSentAt" = NULL, "expiredNotifiedAt" = NULL, "updatedAt" = NOW()
FROM "Merchant" m
WHERE ms."merchantId" = m."id" AND m."status" = 'APPROVED' AND ms."expiresAt" <= NOW();
