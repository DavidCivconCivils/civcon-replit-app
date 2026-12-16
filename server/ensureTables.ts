import { DEFAULT_EMERGENCY_LIMIT } from "../shared/emergencyPo";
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
    SELECT 1 FROM pg_constraint
    WHERE conname = 'app_settings_company_id_key_pk'
      AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'companies' AND column_name = 'updated_by_name')
  `);
  if (applied.rows.length > 0) {
    console.log("[boot] multi-company schema present");
    return;
  }

  console.log("[boot] applying multi-company migration (0008_companies.sql)...");
  await applyMigrationFile("0008_companies.sql", COMPANIES_MIGRATION_LOCK);
  console.log("[boot] multi-company migration applied");
}

// Postgres error codes worth retrying: deadlock, lock timeout, serialization failure.
const RETRYABLE_CODES = new Set(["40P01", "55P03", "40001"]);
const MIGRATION_ATTEMPTS = 6;

// Runs one migration file in a single transaction (all-or-nothing), serialised across
// instances by an advisory lock. During a deploy the previous version is still serving
// queries, so the ALTER TABLEs can deadlock with it or wait behind it indefinitely: a lock
// timeout bounds the wait and those failures are retried, as the SQL is idempotent.
async function applyMigrationFile(name: string, lockId: number): Promise<void> {
  const migration = fs.readFileSync(path.resolve(process.cwd(), "migrations", name), "utf8");
  for (let attempt = 1; ; attempt++) {
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockId})`);
        await tx.execute(sql`SET LOCAL lock_timeout = '10s'`);
        await tx.execute(sql.raw(migration));
      });
      return;
    } catch (error) {
      const code = pgErrorCode(error);
      if (!code || !RETRYABLE_CODES.has(code) || attempt >= MIGRATION_ATTEMPTS) throw error;
      const delayMs = 1000 * 2 ** (attempt - 1);
      console.warn(`[boot] ${name}: ${describePgError(error)} — retrying in ${delayMs / 1000}s (attempt ${attempt}/${MIGRATION_ATTEMPTS})`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

// Drizzle wraps the driver error as `cause`; the Postgres details live there.
function pgError(error: unknown): any {
  const e = error as any;
  return e?.cause && typeof e.cause === "object" ? e.cause : e;
}

function pgErrorCode(error: unknown): string | undefined {
  const code = pgError(error)?.code;
  return typeof code === "string" ? code : undefined;
}

// One short line with the actual database error (the failed query text is long and
// pushes it out of the deployment logs).
export function describePgError(error: unknown): string {
  const e = pgError(error);
  if (!e) return String(error);
  const parts = [`${e.code ?? "error"}: ${e.message ?? String(e)}`];
  if (e.detail) parts.push(`detail: ${e.detail}`);
  if (e.hint) parts.push(`hint: ${e.hint}`);
  if (e.table) parts.push(`table: ${e.table}`);
  if (e.constraint) parts.push(`constraint: ${e.constraint}`);
  if (e.where) parts.push(`where: ${String(e.where).split("\n")[0]}`);
  return parts.join(" | ");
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

const EMERGENCY_LIMIT_MIGRATION_LOCK = 8_019_001;

// Applies migrations/0019_emergency_po_limit.sql once. Its marker row in system_settings
// (created by ensureCatchUpSchema, which must run first) records that it has run.
// The column default is checked on every boot: publishing copies the development database's
// schema to production, which can put an old default back after the marker exists.
// A failure is logged and retried on the next boot: the app works on the old default.
export async function ensureEmergencyLimitDefault(): Promise<void> {
  try {
    const applied = await db.execute(sql`SELECT 1 FROM system_settings WHERE key = 'migration:0019_emergency_po_limit'`);
    if (applied.rows.length > 0) {
      await restoreEmergencyLimitDefault();
      return;
    }
    await applyMigrationFile("0019_emergency_po_limit.sql", EMERGENCY_LIMIT_MIGRATION_LOCK);
    console.log("[boot] emergency PO weekly limit default applied");
  } catch (error) {
    console.error(`[boot] 0019_emergency_po_limit.sql could not be applied; continuing without it: ${describePgError(error)}`);
  }
}

// Only alters the table when the default differs, to avoid locking users on every boot.
// Changes what new accounts start with, never anyone's existing limit.
async function restoreEmergencyLimitDefault(): Promise<void> {
  const column = await db.execute(sql`SELECT column_default FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'emergency_limit'`);
  const current = (column.rows[0] as { column_default?: string | null } | undefined)?.column_default;
  if (current === String(DEFAULT_EMERGENCY_LIMIT)) return;
  await db.execute(sql.raw(`ALTER TABLE "users" ALTER COLUMN "emergency_limit" SET DEFAULT ${DEFAULT_EMERGENCY_LIMIT}`));
  console.log("[boot] emergency PO weekly limit default restored");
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
  // Per-company sender mailbox (Settings > Companies).
  await db.execute(sql`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "sender_email" varchar(255)`);
  await db.execute(sql`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "sender_name" varchar(255)`);
  // Per-company switch to skip the Contracts Manager step (migration 0020).
  await db.execute(sql`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "skip_contracts_approval" boolean DEFAULT false NOT NULL`);
  // QuickBooks PO sync columns (migration 0011). Additive and idempotent, so run every boot.
  for (const stmt of [
    sql`ALTER TABLE "suppliers" ADD COLUMN IF NOT EXISTS "qb_vendor_id" varchar(50)`,
    sql`ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "qb_customer_id" varchar(50)`,
    sql`ALTER TABLE "requisition_items" ADD COLUMN IF NOT EXISTS "qb_account_id" varchar(50)`,
    sql`ALTER TABLE "requisition_items" ADD COLUMN IF NOT EXISTS "qb_class_id" varchar(50)`,
    sql`ALTER TABLE "requisition_items" ADD COLUMN IF NOT EXISTS "qb_tax_code_id" varchar(50)`,
    sql`ALTER TABLE "requisition_items" ADD COLUMN IF NOT EXISTS "qb_item_id" varchar(50)`,
    // QuickBooks vendor chosen for one order only (migration 0016).
    sql`ALTER TABLE "requisitions" ADD COLUMN IF NOT EXISTS "qb_vendor_id" varchar(50)`,
    sql`ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_po_id" varchar(50)`,
    sql`ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_sync_status" varchar(20) DEFAULT 'not_sent' NOT NULL`,
    sql`ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_sync_error" text`,
    sql`ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_synced_at" timestamp`,
    // Employee and driver links to login accounts (migration 0012).
    // QuickBooks catch-up after a reconnect (migration 0018).
    sql`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "qb_realm_id" varchar(50)`,
    sql`ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "qb_last_check" jsonb`,
    sql`ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_review" varchar(30)`,
    sql`ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "qb_review_note" text`,
    sql`UPDATE "companies" c SET "qb_realm_id" = t."realm_id" FROM "quickbooks_tokens" t WHERE t."company_id" = c."id" AND c."qb_realm_id" IS NULL`,
    sql`ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "user_id" varchar REFERENCES "users"("id") ON DELETE SET NULL`,
    sql`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "driver_user_id" varchar REFERENCES "users"("id") ON DELETE SET NULL`,
    // Chapter 8 / beacons flags on vehicles (migration 0013).
    sql`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "has_chapter8" boolean DEFAULT false NOT NULL`,
    sql`ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "has_beacons" boolean DEFAULT false NOT NULL`,
  ]) {
    await db.execute(stmt);
  }
  // Performance indexes (migration 0015). Only speed things up, so a failure is logged, never fatal.
  for (const stmt of [
    sql`CREATE INDEX IF NOT EXISTS "idx_purchase_orders_company_status" ON "purchase_orders" ("company_id", "status")`,
    sql`CREATE INDEX IF NOT EXISTS "idx_purchase_order_audit_trail_po_id" ON "purchase_order_audit_trail" ("purchase_order_id")`,
    sql`CREATE INDEX IF NOT EXISTS "idx_requisitions_requested_by_id" ON "requisitions" ("requested_by_id")`,
    sql`CREATE INDEX IF NOT EXISTS "idx_emergency_pos_company_status" ON "emergency_pos" ("company_id", "status")`,
    sql`CREATE INDEX IF NOT EXISTS "idx_subcontractor_certifications_subcontractor_id" ON "subcontractor_certifications" ("subcontractor_id")`,
    sql`CREATE INDEX IF NOT EXISTS "idx_email_tracking_email_log_id" ON "email_tracking" ("email_log_id")`,
    sql`CREATE INDEX IF NOT EXISTS "idx_email_tracking_tracking_token" ON "email_tracking" ("tracking_token")`,
    sql`CREATE INDEX IF NOT EXISTS "idx_user_companies_company_id" ON "user_companies" ("company_id")`,
    sql`CREATE INDEX IF NOT EXISTS "idx_project_delivery_addresses_project_id" ON "project_delivery_addresses" ("project_id")`,
  ]) {
    try {
      await db.execute(stmt);
    } catch (error) {
      console.error(`[boot] performance index skipped: ${describePgError(error)}`);
    }
  }
  // App-wide settings (e.g. force update). Keep in sync with systemSettings in shared/schema.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "system_settings" (
      "key" varchar(100) PRIMARY KEY,
      "value" jsonb NOT NULL,
      "updated_at" timestamp DEFAULT now(),
      "updated_by_name" varchar(255)
    )
  `);
  // Uploaded company logos (Settings > Companies). Keep in sync with companyLogos in shared/schema.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "company_logos" (
      "company_id" integer PRIMARY KEY REFERENCES "companies"("id") ON DELETE CASCADE,
      "data" text NOT NULL,
      "width" integer NOT NULL,
      "height" integer NOT NULL,
      "updated_at" timestamp DEFAULT now(),
      "updated_by_name" varchar(255)
    )
  `);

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
      console.log(`[boot] applying ${name}...`);
      await applyMigrationFile(name, CATCH_UP_MIGRATION_LOCK);
      console.log(`[boot] ${name} applied`);
    } catch (error) {
      console.error(`[boot] ${name} could not be applied; continuing without it: ${describePgError(error)}`);
    }
  }
}
