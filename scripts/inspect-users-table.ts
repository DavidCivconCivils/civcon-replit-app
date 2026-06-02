/**
 * Inspect the users table internals — figure out WHY is_active won't persist.
 *
 *   tsx scripts/inspect-users-table.ts
 *
 * Shows the set_timestamp trigger function source, then runs an UPDATE+RETURNING
 * + re-select probe to prove whether writes persist.
 */
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL!);

async function main() {
  console.log("\n===== trigger_set_timestamp() SOURCE =====");
  try {
    const fn = await sql`SELECT pg_get_functiondef(p.oid) AS def
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE p.proname = 'trigger_set_timestamp'`;
    for (const row of fn) console.log(row.def);
    if (!fn.length) console.log("(function not found)");
  } catch (e) {
    console.log("could not read function:", (e as Error).message);
  }

  console.log("\n===== RAW UPDATE PROBE (admin@civconcivils.co.uk) =====");
  const beforeRow = await sql`SELECT email, is_active, updated_at FROM users WHERE email = 'admin@civconcivils.co.uk'`;
  console.log("before:", beforeRow);

  const updated = await sql`UPDATE users SET is_active = true WHERE email = 'admin@civconcivils.co.uk' RETURNING email, is_active`;
  console.log("UPDATE ... RETURNING:", updated);

  const afterRow = await sql`SELECT email, is_active FROM users WHERE email = 'admin@civconcivils.co.uk'`;
  console.log("after re-select:", afterRow);

  console.log("\n===== PROBE WITH TRIGGER DISABLED =====");
  try {
    await sql`ALTER TABLE users DISABLE TRIGGER set_timestamp`;
    const upd2 = await sql`UPDATE users SET is_active = true WHERE email = 'admin@civconcivils.co.uk' RETURNING email, is_active`;
    console.log("UPDATE (trigger disabled) RETURNING:", upd2);
    const after2 = await sql`SELECT email, is_active FROM users WHERE email = 'admin@civconcivils.co.uk'`;
    console.log("after re-select (trigger disabled):", after2);
    await sql`ALTER TABLE users ENABLE TRIGGER set_timestamp`;
    console.log("(trigger re-enabled)");
  } catch (e) {
    console.log("disabled-trigger probe failed:", (e as Error).message);
    try { await sql`ALTER TABLE users ENABLE TRIGGER set_timestamp`; } catch {}
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("Inspect failed:", err);
  process.exit(1);
});
