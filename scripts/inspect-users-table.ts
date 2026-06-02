/**
 * Inspect WHY updates to users match zero rows.
 *   tsx scripts/inspect-users-table.ts
 */
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL!);

async function main() {
  console.log("\n===== IDENTITY / SEARCH PATH =====");
  console.log(await sql`SELECT current_user, session_user, current_database(), current_schema()`);
  console.log("search_path:", await sql`SHOW search_path`);

  console.log("\n===== RELATION KIND + RLS =====");
  // relkind: r=table, v=view, m=matview, f=foreign table, p=partitioned table
  console.log(await sql`
    SELECT n.nspname AS schema, c.relname, c.relkind,
           c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced,
           pg_get_userbyid(c.relowner) AS owner
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relname = 'users' ORDER BY n.nspname`);

  console.log("\n===== POLICIES ON users =====");
  const pol = await sql`SELECT polname, polcmd, pg_get_expr(polqual, polrelid) AS using_expr,
           pg_get_expr(polwithcheck, polrelid) AS check_expr
    FROM pg_policy WHERE polrelid = 'users'::regclass`;
  console.log(pol.length ? pol : "(no policies)");

  console.log("\n===== ALL 'users' RELATIONS IN DB (search_path confusion?) =====");
  console.log(await sql`SELECT n.nspname AS schema, c.relkind, count(*) OVER () AS total
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relname = 'users' AND c.relkind IN ('r','v','m','f','p')`);

  console.log("\n===== UPDATE BY PRIMARY KEY =====");
  const row = await sql`SELECT id, email, is_active FROM users WHERE email = 'admin@civconcivils.co.uk'`;
  console.log("selected row:", row);
  if (row.length) {
    const id = row[0].id;
    const upd = await sql`UPDATE users SET is_active = true WHERE id = ${id} RETURNING id, email, is_active, updated_at`;
    console.log(`UPDATE WHERE id='${id}' RETURNING:`, upd);
  }

  console.log("\n===== UNFILTERED UPDATE (how many rows can be written at all?) =====");
  const all = await sql`UPDATE users SET is_active = true RETURNING email`;
  console.log("rows updated by unqualified UPDATE:", all.length);

  process.exit(0);
}

main().catch((err) => {
  console.error("Inspect failed:", err);
  process.exit(1);
});
