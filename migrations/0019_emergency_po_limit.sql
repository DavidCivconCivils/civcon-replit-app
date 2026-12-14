-- Emergency POs: the weekly allowance default goes from 3 to 10. Applied at boot by
-- ensureEmergencyLimitDefault (server/ensureTables.ts).
ALTER TABLE "users" ALTER COLUMN "emergency_limit" SET DEFAULT 10;

-- One-off: move accounts still on the old default to the new one. The marker row and the
-- update are one statement, so it happens exactly once; a limit an administrator later
-- sets back to 3 is left alone.
WITH "marker" AS (
  INSERT INTO "system_settings" ("key", "value")
  VALUES ('migration:0019_emergency_po_limit', 'true'::jsonb)
  ON CONFLICT ("key") DO NOTHING
  RETURNING 1
)
UPDATE "users" SET "emergency_limit" = 10
WHERE "emergency_limit" = 3 AND EXISTS (SELECT 1 FROM "marker");

-- The new Emergency tab shows whether the supplier was emailed. That was never recorded on
-- the order itself, so take it from the email log for orders raised before now.
UPDATE "emergency_pos" e SET "supplier_email_sent" = true, "supplier_email_sent_at" = l."sent_at"
FROM "email_logs" l
WHERE l."email_type" = 'emergency_po' AND l."entity_id" = e."id" AND l."status" = 'sent'
  AND NOT e."supplier_email_sent";
