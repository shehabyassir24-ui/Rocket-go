-- Freeze the original free month independently of paid renewals.
ALTER TABLE "Membership" ADD COLUMN "trialEndsAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN "merchantTrialFeeWaived" BOOLEAN NOT NULL DEFAULT false;

-- Immutable trial audits give the original grant expiry, including renewed memberships.
WITH trials AS (
  SELECT "entityId" AS "merchantId", MIN(CASE WHEN "after"->>'expiresAt' IS NOT NULL THEN (("after"->>'expiresAt')::timestamptz AT TIME ZONE 'UTC') ELSE "createdAt" + INTERVAL '30 days' END) AS "endsAt"
  FROM "AuditLog"
  WHERE "entityType" = 'Merchant' AND "action" = 'MEMBERSHIP_TRIAL_GRANTED'
  GROUP BY "entityId"
)
UPDATE "Membership" m SET "trialEndsAt" = t."endsAt"
FROM trials t WHERE m."merchantId" = t."merchantId";

-- Historical migration-created trial memberships did not emit the trial audit.
UPDATE "Membership" SET "trialEndsAt" = "createdAt" + INTERVAL '30 days'
WHERE "trialEndsAt" IS NULL AND LEFT("id", 6) = 'trial_';

-- Preserve the original terms on still-unaccepted orders during an active trial.
-- Existing charged ledger entries and frozen monetary snapshots are not rewritten.
UPDATE "Order" o SET "merchantTrialFeeWaived" = true
FROM "Membership" m
WHERE o."merchantId" = m."merchantId" AND o."starsChargedAt" IS NULL
  AND o."orderStatus" IN ('AWAITING_PAYMENT', 'AWAITING_MERCHANT_APPROVAL')
  AND o."createdAt" >= m."trialEndsAt" - INTERVAL '30 days'
  AND o."createdAt" < m."trialEndsAt" AND o."createdAt" < m."expiresAt";
