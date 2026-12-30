-- CreateTable
CREATE TABLE "LocalConfig" (
    "id" TEXT NOT NULL,
    "daily" INTEGER NOT NULL DEFAULT 3000,
    "trades" TEXT[],
    "packages" JSONB NOT NULL,
    "plans" JSONB NOT NULL,

    CONSTRAINT "LocalConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Artisan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "owner" TEXT,
    "trade" TEXT NOT NULL,
    "areas" TEXT[],
    "bio" TEXT NOT NULL,
    "hours" TEXT NOT NULL,
    "fee" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "plan" INTEGER NOT NULL DEFAULT 0,
    "until" TIMESTAMP(3),
    "photos" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Artisan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocalJob" (
    "id" TEXT NOT NULL,
    "customer" TEXT NOT NULL,
    "trade" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "winner" TEXT,
    "stars" INTEGER,
    "review" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LocalJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocalLead" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "artisanId" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "price" INTEGER,
    "timing" TEXT,

    CONSTRAINT "LocalLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocalMessage" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "sender" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LocalMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocalMedia" (
    "id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "LocalMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocalAd" (
    "id" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "image" TEXT NOT NULL,
    "receipt" TEXT,
    "method" TEXT,
    "days" INTEGER NOT NULL,
    "cost" INTEGER NOT NULL,
    "start" TIMESTAMP(3) NOT NULL,
    "end" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'draft',
    "views" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LocalAd_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Artisan_owner_key" ON "Artisan"("owner");

-- CreateIndex
CREATE UNIQUE INDEX "Artisan_phone_trade_key" ON "Artisan"("phone", "trade");

-- CreateIndex
CREATE INDEX "LocalJob_customer_createdAt_idx" ON "LocalJob"("customer", "createdAt");

-- CreateIndex
CREATE INDEX "LocalLead_recipient_idx" ON "LocalLead"("recipient");

-- CreateIndex
CREATE UNIQUE INDEX "LocalLead_jobId_artisanId_key" ON "LocalLead"("jobId", "artisanId");

-- CreateIndex
CREATE INDEX "LocalMessage_leadId_createdAt_idx" ON "LocalMessage"("leadId", "createdAt");

-- CreateIndex
CREATE INDEX "LocalAd_author_createdAt_idx" ON "LocalAd"("author", "createdAt");

-- CreateIndex
CREATE INDEX "LocalAd_status_end_idx" ON "LocalAd"("status", "end");

-- AddForeignKey
ALTER TABLE "LocalLead" ADD CONSTRAINT "LocalLead_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "LocalJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalLead" ADD CONSTRAINT "LocalLead_artisanId_fkey" FOREIGN KEY ("artisanId") REFERENCES "Artisan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalMessage" ADD CONSTRAINT "LocalMessage_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "LocalLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
