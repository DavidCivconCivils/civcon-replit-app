-- Optional links from training employees and vehicle drivers to login accounts.
-- Idempotent: server/ensureTables.ts also applies these at boot.
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "user_id" varchar REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "driver_user_id" varchar REFERENCES "users"("id") ON DELETE SET NULL;
