-- Per-company switch: requisitions skip the Contracts Manager and go straight to the Financial
-- Controller. Applied at boot by ensureCatchUpSchema (server/ensureTables.ts).
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "skip_contracts_approval" boolean DEFAULT false NOT NULL;
