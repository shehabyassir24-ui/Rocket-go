-- Driver vehicle type (chosen by the admin when adding a driver)
CREATE TYPE "VehicleType" AS ENUM ('MOTORCYCLE', 'TUKTUK', 'TRICYCLE', 'QUARTER_TRUCK', 'HALF_TRUCK');
ALTER TABLE "Driver" ADD COLUMN "vehicleType" "VehicleType" NOT NULL DEFAULT 'MOTORCYCLE';

-- Each shop's own receiving numbers for customer transfers
ALTER TABLE "Merchant" ADD COLUMN "payInstapay" TEXT,
ADD COLUMN "payVodafoneCash" TEXT;

-- Admin-deleted (anonymized) accounts
ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3);

-- Prices divisible by three: 99 / 198 a month, and yearly plans priced at ten months (two months free).
UPDATE "MembershipPlan" SET "priceCents" = 9900, "sortOrder" = 1 WHERE "code" = 'plus';
UPDATE "MembershipPlan" SET "priceCents" = 19800, "sortOrder" = 2 WHERE "code" = 'premium';
INSERT INTO "MembershipPlan" ("id", "code", "nameAr", "priceCents", "tier", "durationDays", "isActive", "sortOrder", "updatedAt")
VALUES
  ('mplan_plus_yearly', 'plus_yearly', 'الأساسية السنوية (شهرين هدية)', 99000, 'REGULAR', 365, true, 3, NOW()),
  ('mplan_premium_yearly', 'premium_yearly', 'المميزة السنوية (شهرين هدية)', 198000, 'BUSINESS', 365, true, 4, NOW())
ON CONFLICT ("code") DO NOTHING;
