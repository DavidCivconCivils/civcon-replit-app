-- Pending PO + Financial Controller notes on purchase orders
-- Adds a "pending" PO lifecycle: a Pending PO is auto-created at Financial Controller
-- approval (carrying a snapshot of the FC allocation note) and later issued by Finance.
-- Idempotent: safe to re-run. Existing rows keep status 'issued' and their issue_date.

ALTER TABLE "purchase_orders"
  ADD COLUMN IF NOT EXISTS "financial_controller_note" text,
  ADD COLUMN IF NOT EXISTS "issued_by_id" varchar,
  ADD COLUMN IF NOT EXISTS "issued_by_name" varchar(255),
  ADD COLUMN IF NOT EXISTS "issued_at" timestamp;

-- issue_date is now set only when Finance issues the PO; existing rows keep their value.
ALTER TABLE "purchase_orders" ALTER COLUMN "issue_date" DROP NOT NULL;

-- New POs default to 'pending' (awaiting Finance); existing 'issued' rows are unaffected.
ALTER TABLE "purchase_orders" ALTER COLUMN "status" SET DEFAULT 'pending';

-- Match the schema's onDelete: 'set null' for the new issued_by_id FK (guard against re-run).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'purchase_orders_issued_by_id_users_id_fk'
  ) THEN
    ALTER TABLE "purchase_orders"
      ADD CONSTRAINT "purchase_orders_issued_by_id_users_id_fk"
      FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END $$;
