/**
 * Inspect the users table internals — figure out WHY is_active won't persist.
 *
 *   tsx scripts/inspect-users-table.ts
 *
 * Read-only except for one isolated UPDATE+SELECT probe on a single row that it
 * sets back afterward. Reveals column definition, triggers, and rules that could
 * be overriding writes to is_active.
 */
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL!);

async function main() {
  console.log("\n===== is_active COLUMN DEFINITION =====");
  const cols = await sql`
    SELECT column_name, data_type, column_default, is_nullable, is_generated, generation_expression
    FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'is_active'`;
  console.log(cols);

  console.log("\n===== TRIGGERS ON users =====");
  const triggers = await sql`
    SELECT tgname, pg_get_triggerdef(t.oid) AS def
    FROM pg_trigger t
    WHERE t.tgrelid = 'users'::regclass AND NOT t.tgisinternal`;
  console.log(triggers.length ? triggers : "(none)");

  console.log("\n===== RULES ON users =====");
  const rules = await sql`SELECT rulename, definition FROM pg_rules WHERE tablename = 'users'`;
  console.log(rules.length ? rules : "(none)");

  console.log("\n===== RAW UPDATE PROBE (admin@civconcivils.co.uk) =====");
  const beforeRow = await sql`SELECT email, is_active FROM users WHERE email = 'admin@civconcivils.co.uk'`;
  console.log("before:", beforeRow);

  const updated = await sql`UPDATE users SET is_active = true WHERE email = 'admin@civconcivils.co.uk' RETURNING email, is_active`;
  console.log("UPDATE ... RETURNING:", updated);

  const afterRow = await sql`SELECT email, is_active FROM users WHERE email = 'admin@civconcivils.co.uk'`;
  console.log("after re-select:", afterRow);

  console.log("\nInterpretation:");
  console.log(" - If RETURNING shows true but re-select shows false  -> a trigger/rule reverts it.");
  console.log(" - If RETURNING itself shows false                    -> a BEFORE trigger forces it.");
  console.log(" - If after re-select shows true                      -> writes DO persist (earlier ORM update was the problem).");

  process.exit(0);
}

main().catch((err) => {
  console.error("Inspect failed:", err);
  process.exit(1);
});
