-- Rebrand: the platform name in the legal drafts is now "Rocket".
-- Only pages that were never approved are touched, so nothing an administrator approved is rewritten
-- (approved pages are edited from the admin legal screen, which asks for re-approval).
UPDATE "LegalPage"
SET "body" = replace(replace("body", 'صقر (SAQR)', 'Rocket'), 'صقر', 'Rocket'),
    "updatedAt" = now()
WHERE "approvedAt" IS NULL AND "body" LIKE '%صقر%';
