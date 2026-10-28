import { sql } from "drizzle-orm";
import fs from "fs";
import path from "path";
import { db } from "./db";

// Arbitrary constant for pg_advisory_lock so only one instance migrates at a time.
const COMPANIES_MIGRATION_LOCK = 8_008_001;

// Applies migrations/0008_companies.sql (multi-company support) if it hasn't been yet.
// Production schema changes are otherwise manual (scripts/migrate-prod.sh); this one runs at
// boot because the code can't serve any request without it, and a plain drizzle-kit push
// would offer to truncate tables when adding the required company_id columns.
// The SQL is idempotent and never deletes rows. Failure stops the boot loudly rather than
// letting the app run against a schema it can't use.
export async function ensureCompaniesSchema(): Promise<void> {
  const applied = await db.execute(sql`
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'app_settings_company_id_key_pk'
      AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'companies' AND column_name = 'updated_by_name')
  `);
  if (applied.rows.length > 0) {
    console.log("[boot] multi-company schema present");
    return;
  }

  const file = path.resolve(process.cwd(), "migrations/0008_companies.sql");
  const migration = fs.readFileSync(file, "utf8");
  console.log("[boot] applying multi-company migration (0008_companies.sql)...");
  // One transaction: all-or-nothing, and the lock is released when it ends.
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${COMPANIES_MIGRATION_LOCK})`);
    await tx.execute(sql.raw(migration));
  });
  console.log("[boot] multi-company migration applied");
}

// Creates the tables added for Settings > Company details and Settings > Roles & permissions
// if they are missing. db:push only targets the dev database, so without this the deployed
// app fails until someone migrates production by hand. Purely additive and idempotent:
// CREATE TABLE IF NOT EXISTS never alters or drops existing tables or rows.
// Keep these definitions in sync with companySettings / rolePermissions in shared/schema.ts.
export async function ensureTables(): Promise<void> {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS company_settings (
        id integer PRIMARY KEY DEFAULT 1,
        company_name varchar(255) NOT NULL DEFAULT 'Civcon Civil Engineering Ltd',
        registered_address text NOT NULL DEFAULT '113 Brigshaw Drive, Allerton Bywater, WF10 2HS',
        phone varchar(50) NOT NULL DEFAULT '0800 002 5147',
        email varchar(255) NOT NULL DEFAULT 'info@civconcivils.co.uk',
        invoice_email varchar(255) NOT NULL DEFAULT 'accounts.payable@civconcivils.co.uk',
        updated_at timestamp DEFAULT now(),
        updated_by_name varchar(255)
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS role_permissions (
        role varchar(50) NOT NULL,
        permission varchar(100) NOT NULL,
        granted boolean NOT NULL,
        updated_at timestamp DEFAULT now(),
        updated_by_name varchar(255),
        PRIMARY KEY (role, permission)
      )
    `);
    console.log("[boot] company_settings and role_permissions tables present");
  } catch (error) {
    // Don't block boot: the rest of the app works without these tables.
    console.error("[boot] Failed to ensure company_settings / role_permissions tables:", error);
  }
}

// Arbitrary constant so only one instance applies the catch-up migrations at a time.
const CATCH_UP_MIGRATION_LOCK = 8_010_001;

// Brings a database created by db:push (production) up to the current schema at boot:
// the error_logs.company_id column the code writes, then migrations 0009 (indexes and
// foreign keys) and 0010 (settings tables). All idempotent and additive. The column is
// required, so its failure stops the boot; the rest only improves speed and integrity,
// so a failure there (e.g. an old row breaking a new foreign key) is logged and skipped.
export async function ensureCatchUpSchema(): Promise<void> {
  await db.execute(sql`ALTER TABLE "error_logs" ADD COLUMN IF NOT EXISTS "company_id" integer`);

  const applied = await db.execute(sql`
    SELECT 1 FROM pg_indexes WHERE indexname = 'idx_password_reset_tokens_token_hash'
      AND EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_error_logs_company_id')
  `);
  if (applied.rows.length > 0) {
    console.log("[boot] catch-up schema present");
    return;
  }

  for (const name of ["0009_catch_up.sql", "0010_replit_agent_settings.sql"]) {
    try {
      const migration = fs.readFileSync(path.resolve(process.cwd(), "migrations", name), "utf8");
      console.log(`[boot] applying ${name}...`);
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${CATCH_UP_MIGRATION_LOCK})`);
        await tx.execute(sql.raw(migration));
      });
      console.log(`[boot] ${name} applied`);
    } catch (error) {
      console.error(`[boot] ${name} could not be applied; continuing without it:`, error);
    }
  }
}
