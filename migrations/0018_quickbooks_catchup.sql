ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "qb_realm_id" varchar(50);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "qb_last_check" jsonb;
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_review" varchar(30);
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_review_note" text;
UPDATE "companies" c SET "qb_realm_id" = t."realm_id" FROM "quickbooks_tokens" t WHERE t."company_id" = c."id" AND c."qb_realm_id" IS NULL;
