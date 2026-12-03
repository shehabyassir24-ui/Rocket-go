-- Shop reviews (applied by migration 20261203120000_reviews_and_brand). Kept here with the other hand-written protections.
ALTER TABLE "ShopReview" ADD CONSTRAINT "ShopReview_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "ShopReview" ADD CONSTRAINT "ShopReview_comment_length" CHECK ("comment" IS NULL OR char_length("comment") BETWEEN 1 AND 500);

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
