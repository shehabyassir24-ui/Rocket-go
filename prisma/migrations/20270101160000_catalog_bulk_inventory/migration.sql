ALTER TABLE "Product" ADD COLUMN "barcode" TEXT, ADD COLUMN "stockQuantity" INTEGER;
ALTER TABLE "OrderItem" ADD COLUMN "stockReserved" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Product_merchantId_barcode_key" ON "Product"("merchantId", "barcode");
CREATE INDEX "Product_barcode_idx" ON "Product"("barcode");
ALTER TABLE "Product" ADD CONSTRAINT "Product_stock_nonnegative" CHECK ("stockQuantity" >= 0);
