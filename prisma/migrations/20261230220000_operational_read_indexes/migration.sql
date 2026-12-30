-- Additive indexes for date-window reports, order item joins, and rate-limit cleanup.
CREATE INDEX "Order_merchantId_createdAt_idx" ON "Order"("merchantId", "createdAt");
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "ShopReview_merchantId_createdAt_idx" ON "ShopReview"("merchantId", "createdAt");
CREATE INDEX "RateLimitHit_createdAt_idx" ON "RateLimitHit"("createdAt");
