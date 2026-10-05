-- Company details (name, registered address, contact) printed on requisition and PO PDFs.
-- Single-row table seeded with the values previously hardcoded in server/pdf.ts.
-- Idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS "company_settings" (
  "id" integer PRIMARY KEY DEFAULT 1,
  "company_name" varchar(255) NOT NULL DEFAULT 'Civcon Civil Engineering Ltd',
  "registered_address" text NOT NULL DEFAULT '113 Brigshaw Drive, Allerton Bywater, WF10 2HS',
  "phone" varchar(50) NOT NULL DEFAULT '0800 002 5147',
  "email" varchar(255) NOT NULL DEFAULT 'info@civconcivils.co.uk',
  "invoice_email" varchar(255) NOT NULL DEFAULT 'accounts.payable@civconcivils.co.uk',
  "updated_at" timestamp DEFAULT now(),
  "updated_by_name" varchar(255)
);

INSERT INTO "company_settings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
