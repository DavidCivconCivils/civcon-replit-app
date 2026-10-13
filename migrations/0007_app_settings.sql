-- Key/value app settings (used for configurable report email recipients).
-- Idempotent: safe to re-run. No rows are seeded; code falls back to defaults
-- matching the previous hardcoded recipients.
CREATE TABLE IF NOT EXISTS "app_settings" (
  "key" varchar(100) PRIMARY KEY,
  "value" jsonb NOT NULL,
  "updated_at" timestamp DEFAULT now(),
  "updated_by" varchar REFERENCES "users"("id") ON DELETE SET NULL
);
