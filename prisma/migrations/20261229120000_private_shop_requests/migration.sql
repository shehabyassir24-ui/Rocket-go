-- AlterTable
ALTER TABLE "Merchant" ADD COLUMN     "whatsappOptInAt" TIMESTAMP(3),
ADD COLUMN     "whatsappOptInPhone" TEXT;

-- AlterTable
ALTER TABLE "WantedRequest" ADD COLUMN     "directKey" TEXT,
ADD COLUMN     "targetMerchantId" TEXT;

-- CreateTable
CREATE TABLE "DirectMessage" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "DirectMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MerchantAlert" (
    "path" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "optInAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "MerchantAlert_pkey" PRIMARY KEY ("path")
);

-- CreateIndex
CREATE INDEX "DirectMessage_requestId_createdAt_idx" ON "DirectMessage"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "MerchantAlert_dueAt_idx" ON "MerchantAlert"("dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "WantedRequest_directKey_key" ON "WantedRequest"("directKey");

-- CreateIndex
CREATE INDEX "WantedRequest_targetMerchantId_createdAt_idx" ON "WantedRequest"("targetMerchantId", "createdAt");

-- AddForeignKey
ALTER TABLE "WantedRequest" ADD CONSTRAINT "WantedRequest_targetMerchantId_fkey" FOREIGN KEY ("targetMerchantId") REFERENCES "Merchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectMessage" ADD CONSTRAINT "DirectMessage_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "WantedRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectMessage" ADD CONSTRAINT "DirectMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchantAlert" ADD CONSTRAINT "MerchantAlert_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
