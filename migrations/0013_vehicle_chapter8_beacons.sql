-- Chapter 8 markings and amber beacons flags on vehicles.
-- Idempotent: server/ensureTables.ts also applies these at boot.
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "has_chapter8" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "has_beacons" boolean DEFAULT false NOT NULL;
