-- Keep every existing phone shop and product. Sales shops can opt into repairs.
ALTER TABLE "Merchant" ADD COLUMN "phoneRepairEnabled" BOOLEAN NOT NULL DEFAULT false;
INSERT INTO "BusinessType" ("code","nameAr","sortOrder","updatedAt") VALUES ('phones','موبايلات - مبيعات',3,CURRENT_TIMESTAMP),('phone_repair','موبايلات - صيانة',3,CURRENT_TIMESTAMP) ON CONFLICT ("code") DO NOTHING;
UPDATE "BusinessType" SET "nameAr"='موبايلات - مبيعات',"updatedAt"=CURRENT_TIMESTAMP WHERE "code"='phones' AND "nameAr" IN ('تليفونات','موبايلات');
CREATE TYPE "RepairStatus" AS ENUM ('REQUESTED','RECEIVED','QUOTED','APPROVED','IN_REPAIR','RETURN_REQUESTED','READY','RETURNED','CANCELLED');
CREATE TABLE "RepairTicket" (
  "id" TEXT NOT NULL,
  "number" SERIAL NOT NULL,
  "customerId" TEXT NOT NULL,
  "merchantId" TEXT NOT NULL,
  "device" TEXT NOT NULL,
  "issue" TEXT NOT NULL,
  "deviceValueCents" INTEGER,
  "intakeCondition" TEXT,
  "diagnosis" TEXT,
  "repairCostCents" INTEGER,
  "expectedReadyOn" DATE,
  "report" TEXT,
  "status" "RepairStatus" NOT NULL DEFAULT 'REQUESTED',
  "receivedAt" TIMESTAMP(3),
  "approvedAt" TIMESTAMP(3),
  "returnedAt" TIMESTAMP(3),
  "courierTripId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RepairTicket_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RepairTicket_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RepairTicket_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "RepairTicket_courierTripId_fkey" FOREIGN KEY ("courierTripId") REFERENCES "CourierTrip"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "RepairTicket_cost_check" CHECK (("deviceValueCents" IS NULL OR "deviceValueCents" BETWEEN 0 AND 100000000) AND ("repairCostCents" IS NULL OR "repairCostCents" BETWEEN 0 AND 100000000))
);
CREATE UNIQUE INDEX "RepairTicket_number_key" ON "RepairTicket"("number");
CREATE UNIQUE INDEX "RepairTicket_courierTripId_key" ON "RepairTicket"("courierTripId");
CREATE INDEX "RepairTicket_customerId_createdAt_idx" ON "RepairTicket"("customerId","createdAt");
CREATE INDEX "RepairTicket_merchantId_status_createdAt_idx" ON "RepairTicket"("merchantId","status","createdAt");
