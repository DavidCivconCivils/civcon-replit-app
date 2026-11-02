-- Multi-company support.
-- Users stay shared; every other business record belongs to one company.
-- All existing data is assigned to company 1 (Civcon), and every existing user
-- is given access to it, so behaviour is unchanged until a second company is added.
-- Idempotent: safe to re-run. Applied automatically at boot (server/ensureTables.ts).
-- Tables that only exist from 0009_catch_up are skipped here.

CREATE TABLE IF NOT EXISTS "companies" (
  "id" serial PRIMARY KEY,
  "name" varchar(255) NOT NULL UNIQUE,
  "code" varchar(10) NOT NULL UNIQUE,
  "number_prefix" varchar(20) NOT NULL DEFAULT '',
  "address" text,
  "phone" varchar(50),
  "email" varchar(255),
  "accounts_email" varchar(255),
  "procurement_email" varchar(255),
  "compliance_email" varchar(255),
  "terms_url" varchar(500),
  "logo_file" varchar(255),
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now(),
  "updated_by_name" varchar(255)
);
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "updated_by_name" varchar(255);

-- Seed the existing company (once). Its details come from Settings > Company details
-- (the old single-row company_settings table) when that exists, else the original values.
-- number_prefix '' keeps the existing REQ-YYYY-XXXX / PO-YYYY-XXXXX numbering.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "companies" WHERE "id" = 1) THEN
    INSERT INTO "companies" ("id", "name", "code", "number_prefix", "address", "phone", "email", "accounts_email",
      "procurement_email", "compliance_email", "terms_url", "logo_file")
    VALUES (1, 'Civcon Civil Engineering Ltd', 'CCE', '',
      '113 Brigshaw Drive, Allerton Bywater, WF10 2HS', '0800 002 5147',
      'info@civconcivils.co.uk', 'accounts.payable@civconcivils.co.uk',
      'procurement@civconcivils.co.uk', 'compliance@civconcivils.co.uk',
      'https://civconcivils.co.uk/wp-content/uploads/2025/02/Purchase-Order-Terms-and-Conditions.pdf',
      'Civcon Logo.png');
    IF to_regclass('public.company_settings') IS NOT NULL THEN
      UPDATE "companies" c SET
        "name" = cs.company_name,
        "address" = cs.registered_address,
        "phone" = NULLIF(cs.phone, ''),
        "email" = NULLIF(cs.email, ''),
        "accounts_email" = NULLIF(cs.invoice_email, ''),
        "updated_by_name" = cs.updated_by_name
      FROM "company_settings" cs
      WHERE c."id" = 1 AND cs."id" = 1;
    END IF;
  END IF;
END $$;
SELECT setval(pg_get_serial_sequence('companies', 'id'), GREATEST((SELECT MAX("id") FROM "companies"), 1));

CREATE TABLE IF NOT EXISTS "user_companies" (
  "user_id" varchar NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "company_id" integer NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
  "created_at" timestamp DEFAULT now(),
  PRIMARY KEY ("user_id", "company_id")
);

-- Every existing user keeps access to the existing company.
INSERT INTO "user_companies" ("user_id", "company_id")
SELECT "id", 1 FROM "users"
ON CONFLICT DO NOTHING;

-- Required company_id: backfill with 1, then drop the default so application code
-- must always set it explicitly (a forgotten company_id fails instead of leaking into Civcon).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'projects', 'suppliers', 'requisitions', 'purchase_orders', 'subcontractors', 'employees',
    'emergency_pos', 'vehicles', 'insurance_documents', 'notifications',
    'purchase_order_audit_trail', 'quickbooks_tokens', 'app_settings'
  ] LOOP
    -- Tables created later (0009_catch_up) get company_id there.
    CONTINUE WHEN to_regclass(t) IS NULL;
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS "company_id" integer DEFAULT 1', t);
    EXECUTE format('UPDATE %I SET "company_id" = 1 WHERE "company_id" IS NULL', t);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN "company_id" SET NOT NULL', t);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN "company_id" DROP DEFAULT', t);
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints
      WHERE constraint_name = t || '_company_id_companies_id_fk'
    ) THEN
      EXECUTE format(
        'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("company_id") REFERENCES "companies"("id")%s',
        t, t || '_company_id_companies_id_fk',
        CASE WHEN t = 'app_settings' THEN ' ON DELETE CASCADE' ELSE '' END
      );
    END IF;
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I ("company_id")', 'idx_' || t || '_company_id', t);
  END LOOP;

  -- Optional company_id (rows written by background jobs or before a company is chosen).
  FOREACH t IN ARRAY ARRAY['email_logs', 'email_queue', 'system_logs'] LOOP
    CONTINUE WHEN to_regclass(t) IS NULL;
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS "company_id" integer', t);
    EXECUTE format('UPDATE %I SET "company_id" = 1 WHERE "company_id" IS NULL', t);
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints
      WHERE constraint_name = t || '_company_id_companies_id_fk'
    ) THEN
      EXECUTE format(
        'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("company_id") REFERENCES "companies"("id")',
        t, t || '_company_id_companies_id_fk'
      );
    END IF;
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I ("company_id")', 'idx_' || t || '_company_id', t);
  END LOOP;
END $$;

-- Contract numbers and vehicle registrations are unique per company, not globally.
ALTER TABLE "projects" DROP CONSTRAINT IF EXISTS "projects_contract_number_unique";
ALTER TABLE IF EXISTS "vehicles" DROP CONSTRAINT IF EXISTS "vehicles_registration_unique";
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'projects_company_contract_number_unique') THEN
    ALTER TABLE "projects" ADD CONSTRAINT "projects_company_contract_number_unique" UNIQUE ("company_id", "contract_number");
  END IF;
  IF to_regclass('vehicles') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'vehicles_company_registration_unique') THEN
    ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_company_registration_unique" UNIQUE ("company_id", "registration");
  END IF;
END $$;

-- Settings are per company: primary key becomes (company_id, key).
-- (app_settings may not exist yet; 0009_catch_up then creates it with this key.)
DO $$
DECLARE
  old_pk text;
BEGIN
  IF to_regclass('public.app_settings') IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = to_regclass('public.app_settings') AND conname = 'app_settings_company_id_key_pk'
  ) THEN
    -- Drop the old single-column primary key, whatever it is called.
    SELECT conname INTO old_pk FROM pg_constraint
    WHERE conrelid = to_regclass('public.app_settings') AND contype = 'p';
    IF old_pk IS NOT NULL THEN
      EXECUTE format('ALTER TABLE "app_settings" DROP CONSTRAINT %I', old_pk);
    END IF;
    ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_company_id_key_pk" PRIMARY KEY ("company_id", "key");
  END IF;
END $$;
