-- Preserve unrelated zones, historical rates and every placed order.
BEGIN;
CREATE TEMP TABLE taftish_ids ON COMMIT DROP AS
SELECT id FROM "DeliveryZone"
WHERE btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')) IN
('تفتيش كفر سعد','التفتيش','داخل التفتيش','تفتيش','داخل تفتيش كفر سعد','تفتيش كفرسعد','تفتيش كفر سعد - دمياط','تفتيش كفر سعد – دمياط');
WITH added AS (
  INSERT INTO "DeliveryZone" (id, name)
  SELECT 'rockettaftishkafrsaad01','تفتيش كفر سعد'
  WHERE NOT EXISTS (SELECT 1 FROM taftish_ids)
  RETURNING id
) INSERT INTO taftish_ids SELECT id FROM added;
INSERT INTO "DeliveryFeeVersion" (id,"zoneId","feeCents","effectiveFrom","createdById")
SELECT 'taftish10' || md5(id), id, 1000, CURRENT_TIMESTAMP, 'system:taftish-20270102' FROM taftish_ids;
COMMIT;
