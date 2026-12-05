-- CreateEnum
CREATE TYPE "ComplaintCategory" AS ENUM ('MISSING_ITEM', 'WRONG_ITEM', 'LATE', 'COLD_FOOD', 'NOT_DELIVERED', 'DRIVER_BEHAVIOR', 'OTHER');

-- AlterEnum
ALTER TYPE "StarReason" ADD VALUE 'LATE_COMPENSATION';

-- AlterTable
ALTER TABLE "Address" ADD COLUMN     "landmark" TEXT,
ADD COLUMN     "notes" TEXT;

-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN     "category" "ComplaintCategory" NOT NULL DEFAULT 'OTHER';

-- AlterTable
ALTER TABLE "DeliveryRecord" ADD COLUMN     "handoffCode" TEXT;
