/**
 * Database diagnostic — run on Replit (dev shell AND/OR production) to see the
 * ground truth: WHICH database the app is connected to, and the exact state of
 * every user account in it.
 *
 *   tsx scripts/db-diagnostic.ts
 *
 * Run it in the DEV shell, then (if different) in the PRODUCTION shell, and
 * compare the "DB IDENTITY" lines. If the host/db name differ, dev and prod are
 * separate databases — which fully explains a reset that "works" but login that
 * doesn't.
 *
 * Credentials are masked; only host + database name are printed.
 */
import { db } from "../server/db";
import { users } from "../shared/schema";

function safeDate(value: any): string {
  if (!value) return "never";
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? `invalid(${String(value)})` : d.toISOString();
}

function describeDatabaseUrl(raw: string | undefined) {
  if (!raw) return "DATABASE_URL is NOT set";
  try {
    const u = new URL(raw);
    return `host=${u.hostname}  db=${u.pathname.replace("/", "")}  user=${u.username}  (password masked)`;
  } catch {
    return "DATABASE_URL set but could not be parsed";
  }
}

async function main() {
  console.log("\n========== DB IDENTITY ==========");
  console.log(describeDatabaseUrl(process.env.DATABASE_URL));
  console.log("NODE_ENV =", process.env.NODE_ENV || "(unset)");

  console.log("\n========== USER ACCOUNTS ==========");
  const all = await db.select().from(users);
  console.log(`Total users in THIS database: ${all.length}\n`);

  for (const u of all) {
    const pw = u.password || "";
    const dotParts = pw.split(".");
    const looksLikeScrypt = dotParts.length === 2 && dotParts[0].length === 128 && dotParts[1].length === 32;
    console.log(
      [
        `email=${u.email}`,
        `role=${u.role}`,
        `isActive=${JSON.stringify(u.isActive)}`, // shows true / false / null distinctly
        `pwLen=${pw.length}`,
        `pwFormat=${looksLikeScrypt ? "scrypt(hash.salt) OK" : "NOT scrypt format"}`,
        `lastLoginAt=${safeDate(u.lastLoginAt)}`,
      ].join("  |  "),
    );
  }

  console.log("\nDone.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Diagnostic failed:", err);
  process.exit(1);
});
