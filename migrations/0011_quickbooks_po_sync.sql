-- QuickBooks PO sync: vendor/customer links, per-line coding and per-PO sync state.
-- Idempotent: server/ensureTables.ts also applies these at boot.
ALTER TABLE "suppliers" ADD COLUMN IF NOT EXISTS "qb_vendor_id" varchar(50);--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "qb_customer_id" varchar(50);--> statement-breakpoint
ALTER TABLE "requisition_items" ADD COLUMN IF NOT EXISTS "qb_account_id" varchar(50);--> statement-breakpoint
ALTER TABLE "requisition_items" ADD COLUMN IF NOT EXISTS "qb_class_id" varchar(50);--> statement-breakpoint
ALTER TABLE "requisition_items" ADD COLUMN IF NOT EXISTS "qb_tax_code_id" varchar(50);--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_po_id" varchar(50);--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_sync_status" varchar(20) DEFAULT 'not_sent' NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_sync_error" text;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_synced_at" timestamp;
