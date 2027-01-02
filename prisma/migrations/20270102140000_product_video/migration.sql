-- Only metadata in Postgres; compressed media remains in private object storage.
ALTER TABLE "Product" ADD COLUMN "videoKey" TEXT,
ADD COLUMN "videoBytes" INTEGER,
ADD COLUMN "videoDurationMs" INTEGER;
ALTER TABLE "Product" ADD CONSTRAINT "product_video_metadata" CHECK (
  ("videoKey" IS NULL AND "videoBytes" IS NULL AND "videoDurationMs" IS NULL) OR
  ("videoKey" IS NOT NULL AND "videoBytes" IS NOT NULL AND "videoDurationMs" IS NOT NULL AND "videoBytes" BETWEEN 1 AND 2097152 AND "videoDurationMs" BETWEEN 1 AND 15000)
);
