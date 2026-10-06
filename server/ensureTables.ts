import { sql } from "drizzle-orm";
import { db } from "./db";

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
