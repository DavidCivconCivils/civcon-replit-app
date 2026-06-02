/**
 * Compare what the neon-http driver vs node-postgres see for the SAME queries
 * against the SAME DATABASE_URL. Determines whether server/db.ts should switch
 * to node-postgres.
 *
 *   tsx scripts/compare-drivers.ts
 */
import { neon } from "@neondatabase/serverless";
import pkg from "pg";

const { Pool } = pkg;
const url = process.env.DATABASE_URL!;

async function viaNeon() {
  const sql = neon(url);
  const out: Record<string, any> = {};
  out.users = (await sql`SELECT count(*)::int AS c FROM users`)[0]?.c;
  out.usersActive = (await sql`SELECT count(*)::int AS c FROM users WHERE is_active = true`)[0]?.c;
  out.admin = (await sql`SELECT email, is_active, updated_at FROM users WHERE email='admin@civconcivils.co.uk'`)[0];
  try { out.requisitions = (await sql`SELECT count(*)::int AS c FROM requisitions`)[0]?.c; } catch (e) { out.requisitions = `err:${(e as Error).message}`; }
  try { out.projects = (await sql`SELECT count(*)::int AS c FROM projects`)[0]?.c; } catch (e) { out.projects = `err:${(e as Error).message}`; }
  try { out.sessions = (await sql`SELECT count(*)::int AS c FROM sessions`)[0]?.c; } catch (e) { out.sessions = `err:${(e as Error).message}`; }
  return out;
}

async function viaPg() {
  const pool = new Pool({ connectionString: url, ssl: url.includes("neon") ? { rejectUnauthorized: false } : undefined });
  const c = await pool.connect();
  const out: Record<string, any> = {};
  try {
    out.users = (await c.query(`SELECT count(*)::int AS c FROM users`)).rows[0]?.c;
    out.usersActive = (await c.query(`SELECT count(*)::int AS c FROM users WHERE is_active = true`)).rows[0]?.c;
    out.admin = (await c.query(`SELECT email, is_active, updated_at FROM users WHERE email='admin@civconcivils.co.uk'`)).rows[0];
    out.requisitions = (await c.query(`SELECT count(*)::int AS c FROM requisitions`)).rows[0]?.c;
    out.projects = (await c.query(`SELECT count(*)::int AS c FROM projects`)).rows[0]?.c;
    out.sessions = (await c.query(`SELECT count(*)::int AS c FROM sessions`)).rows[0]?.c;
  } finally { c.release(); await pool.end(); }
  return out;
}

async function main() {
  console.log("\n===== neon-http (@neondatabase/serverless) =====");
  console.log(await viaNeon());
  console.log("\n===== node-postgres (pg) =====");
  console.log(await viaPg());
  console.log("\nIf the two blocks disagree (esp. usersActive / admin.is_active), the neon-http driver is the bug and server/db.ts must use node-postgres.");
  process.exit(0);
}

main().catch((err) => { console.error("Compare failed:", err); process.exit(1); });
