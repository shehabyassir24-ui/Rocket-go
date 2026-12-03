-- ───────── Shop reviews: customers rate the shop of a sub-order they received ─────────
CREATE TABLE "ShopReview" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "hiddenAt" TIMESTAMP(3),
    "hiddenById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ShopReview_orderId_key" ON "ShopReview"("orderId");
CREATE INDEX "ShopReview_merchantId_hiddenAt_createdAt_idx" ON "ShopReview"("merchantId", "hiddenAt", "createdAt");
CREATE INDEX "ShopReview_customerId_idx" ON "ShopReview"("customerId");

ALTER TABLE "ShopReview" ADD CONSTRAINT "ShopReview_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ShopReview" ADD CONSTRAINT "ShopReview_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ShopReview" ADD CONSTRAINT "ShopReview_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Protections Prisma cannot express (also kept in prisma/manual/010_reviews.sql).
ALTER TABLE "ShopReview" ADD CONSTRAINT "ShopReview_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "ShopReview" ADD CONSTRAINT "ShopReview_comment_length" CHECK ("comment" IS NULL OR char_length("comment") BETWEEN 1 AND 500);

-- A review is never deleted (an admin hides it instead) and always stays tied to the same order, shop and author.
CREATE FUNCTION rocket_review_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'ShopReview cannot be deleted';
  END IF;
  IF NEW."orderId" <> OLD."orderId" OR NEW."merchantId" <> OLD."merchantId" OR NEW."customerId" <> OLD."customerId" THEN
    RAISE EXCEPTION 'The owner of a ShopReview cannot change';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER review_guard BEFORE UPDATE OR DELETE ON "ShopReview"
  FOR EACH ROW EXECUTE FUNCTION rocket_review_guard();

-- ───────── More business kinds (admins can still rename or hide any of them) ─────────
INSERT INTO "BusinessType" ("code", "nameAr", "isActive", "sortOrder", "createdAt", "updatedAt") VALUES
  ('herbalist', 'عطارة', true, 10, now(), now()),
  ('fish', 'أسماك', true, 11, now(), now()),
  ('bird', 'طيور ومستلزماتها', true, 12, now(), now()),
  ('cosmetics', 'مستحضرات تجميل', true, 13, now(), now()),
  ('eyewear', 'نظارات', true, 14, now(), now()),
  ('stationery', 'مكتبات دراسية', true, 15, now(), now())
ON CONFLICT ("code") DO NOTHING;

-- ───────── Brand: database functions carry the Rocket name (triggers follow the function, nothing else changes) ─────────
ALTER FUNCTION saqr_forbid_mutation() RENAME TO rocket_forbid_mutation;
ALTER FUNCTION saqr_settlement_guard() RENAME TO rocket_settlement_guard;
ALTER FUNCTION saqr_offer_extension_guard() RENAME TO rocket_offer_extension_guard;
ALTER FUNCTION saqr_contest_award_guard() RENAME TO rocket_contest_award_guard;
ALTER FUNCTION saqr_complaint_guard() RENAME TO rocket_complaint_guard;
ALTER FUNCTION saqr_order_money_guard() RENAME TO rocket_order_money_guard;
ALTER FUNCTION saqr_recovery_code_guard() RENAME TO rocket_recovery_code_guard;
ALTER TRIGGER saqr_recovery_code_guard ON "AdminRecoveryCode" RENAME TO recovery_code_guard;
