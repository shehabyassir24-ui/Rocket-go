-- Additive only: historical deliveries are never charged retroactively.
ALTER TABLE "DeliveryRecord" ADD COLUMN "rocketRiderPercent" INTEGER,
ADD COLUMN "rocketShareCents" INTEGER,
ADD COLUMN "rocketSettledAt" TIMESTAMP(3),
ADD COLUMN "rocketSettledById" TEXT,
ADD COLUMN "rocketSettlementRef" TEXT;
ALTER TABLE "DeliveryRecord" ADD CONSTRAINT "rocket_delivery_split_valid" CHECK (
  ("rocketRiderPercent" IS NULL OR "rocketRiderPercent" BETWEEN 0 AND 100)
  AND ("rocketShareCents" IS NULL OR ("rocketRiderPercent" IS NOT NULL AND "rocketShareCents" BETWEEN 0 AND "feeExpectedCents"))
  AND (("rocketSettledAt" IS NULL AND "rocketSettledById" IS NULL AND "rocketSettlementRef" IS NULL)
    OR ("rocketSettledAt" IS NOT NULL AND "rocketSettledById" IS NOT NULL AND "rocketSettlementRef" IS NOT NULL
       AND "rocketShareCents" IS NOT NULL AND "rocketShareCents" > 0 AND "collectionStatus" = 'COLLECTED' AND "deliveredAt" IS NOT NULL AND "collectedAt" IS NOT NULL))
);
CREATE INDEX "DeliveryRecord_rocket_cash_idx" ON "DeliveryRecord"("rocketSettledAt", "collectionStatus", "deliveredAt");
CREATE INDEX "DeliveryRecord_driverId_deliveredAt_idx" ON "DeliveryRecord"("driverId", "deliveredAt");
