/**
 * Reactivate users using node-postgres (pg.Pool) — the SAME driver auth.ts uses
 * for sessions (proven to write successfully against Replit's helium DB).
 *
 *   tsx scripts/activate-via-pg.ts
 *
 * If this persists where the neon-http driver did not, the root cause is that
 * @neondatabase/serverless silently no-ops writes against helium, and server/db.ts
 * must switch to node-postgres.
 */
import pg from "pg";

async function main() {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL?.includes("neon") ? { rejectUnauthorized: false } : undefined,
  });

  const client = await pool.connect();
  try {
    const before = await client.query(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE is_active IS NOT TRUE)::int AS inactive FROM users`,
    );
    console.log("before:", before.rows[0]);

    const upd = await client.query(`UPDATE users SET is_active = true WHERE is_active IS NOT TRUE`);
    console.log("rows updated (pg rowCount):", upd.rowCount);

    const after = await client.query(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE is_active IS NOT TRUE)::int AS inactive FROM users`,
    );
    console.log("after:", after.rows[0]);

    const list = await client.query(`SELECT email, is_active FROM users ORDER BY email`);
    for (const r of list.rows) console.log(`  ${r.email}  is_active=${r.is_active}`);
  } finally {
    client.release();
    await pool.end();
  }

  console.log("\nDone.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Activation (pg) failed:", err);
  process.exit(1);
});
