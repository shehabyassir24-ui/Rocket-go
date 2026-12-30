CREATE TYPE "CourierStatus" AS ENUM ('REQUESTED','QUOTED','ACCEPTED','ASSIGNED','PICKED_UP','DELIVERED','CANCELLED');
CREATE TABLE "CourierTrip" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "pickup" TEXT NOT NULL,
    "dropoff" TEXT NOT NULL,
    "pickupLat" DOUBLE PRECISION,
    "pickupLng" DOUBLE PRECISION,
    "dropoffLat" DOUBLE PRECISION,
    "dropoffLng" DOUBLE PRECISION,
    "detail" TEXT NOT NULL,
    "status" "CourierStatus" NOT NULL DEFAULT 'REQUESTED',
    "priceCents" INTEGER,
    "riderCents" INTEGER,
    "driverLabel" TEXT,
    "collectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CourierTrip_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CourierTrip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CourierTrip_price_check" CHECK ("priceCents" IS NULL OR ("priceCents" >= 1000 AND "priceCents" <= 1000000)),
    CONSTRAINT "CourierTrip_rider_check" CHECK ("riderCents" IS NULL OR ("riderCents" >= 0 AND "priceCents" IS NOT NULL AND "riderCents" <= "priceCents"))
);
CREATE UNIQUE INDEX "CourierTrip_number_key" ON "CourierTrip"("number");
CREATE INDEX "CourierTrip_userId_createdAt_idx" ON "CourierTrip"("userId","createdAt");
CREATE INDEX "CourierTrip_status_createdAt_idx" ON "CourierTrip"("status","createdAt");
