-- «مطلوب»: customer requests for hard-to-find items, shop offers, and the Wanted list.
-- CreateEnum
CREATE TYPE "WantedStatus" AS ENUM ('OPEN', 'FULFILLED', 'CLOSED');

-- CreateEnum
CREATE TYPE "WantedOfferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "WantedRequest" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "customerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "businessType" TEXT,
    "imageKey" TEXT,
    "areaLabel" TEXT,
    "status" "WantedStatus" NOT NULL DEFAULT 'OPEN',
    "closedByAdminId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedOfferId" TEXT,
    "parentOrderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WantedRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WantedOffer" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "prepMinutes" INTEGER NOT NULL,
    "deliveryFeeCents" INTEGER NOT NULL,
    "note" TEXT,
    "status" "WantedOfferStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WantedOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WantedRequest_number_key" ON "WantedRequest"("number");

-- CreateIndex
CREATE UNIQUE INDEX "WantedRequest_acceptedOfferId_key" ON "WantedRequest"("acceptedOfferId");

-- CreateIndex
CREATE INDEX "WantedRequest_status_expiresAt_createdAt_idx" ON "WantedRequest"("status", "expiresAt", "createdAt");

-- CreateIndex
CREATE INDEX "WantedRequest_customerId_createdAt_idx" ON "WantedRequest"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "WantedOffer_merchantId_status_idx" ON "WantedOffer"("merchantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WantedOffer_requestId_merchantId_key" ON "WantedOffer"("requestId", "merchantId");

-- AddForeignKey
ALTER TABLE "WantedRequest" ADD CONSTRAINT "WantedRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WantedOffer" ADD CONSTRAINT "WantedOffer_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "WantedRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WantedOffer" ADD CONSTRAINT "WantedOffer_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Money is never negative; sizes stay sane even if a bug skips validation.
ALTER TABLE "WantedOffer" ADD CONSTRAINT "WantedOffer_money_check" CHECK ("priceCents" > 0 AND "deliveryFeeCents" >= 0 AND "prepMinutes" > 0);
ALTER TABLE "WantedRequest" ADD CONSTRAINT "WantedRequest_quantity_check" CHECK ("quantity" BETWEEN 1 AND 100);
