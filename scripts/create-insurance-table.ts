/**
 * Targeted migration: creates insurance_documents table only.
 * Run with: npx tsx scripts/create-insurance-table.ts
 */
import { neon } from "@neondatabase/serverless";
import * as dotenv from "dotenv";
dotenv.config();

const sql = neon(process.env.DATABASE_URL!);

async function run() {
  console.log("Creating insurance_documents table...");

  await sql`
    CREATE TABLE IF NOT EXISTS insurance_documents (
      id            SERIAL PRIMARY KEY,
      name          VARCHAR(255) NOT NULL,
      type          VARCHAR(100) NOT NULL,
      policy_number VARCHAR(100),
      insurer       VARCHAR(255),
      start_date    DATE,
      expiry_date   DATE NOT NULL,
      description   TEXT,
      document_url  VARCHAR(500),
      added_by_id   VARCHAR REFERENCES users(id) ON DELETE SET NULL,
      created_at    TIMESTAMP DEFAULT NOW(),
      updated_at    TIMESTAMP DEFAULT NOW()
    )
  `;

  console.log("✓ insurance_documents table created (or already exists).");
}

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
