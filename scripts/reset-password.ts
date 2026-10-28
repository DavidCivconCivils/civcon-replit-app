/**
 * Reset one user's password — run in a shell where DATABASE_URL is set.
 *
 *   tsx scripts/reset-password.ts --email user@example.com --password '<new password>' [--activate]
 *
 * RESET_EMAIL / RESET_PASSWORD may be used instead of the flags (keeps the
 * password out of shell history). The password is never printed.
 *
 *  - Uses the same scrypt hashing as the login path (server/auth.ts).
 *  - Writes through the app's own connection (server/db.ts), then reads the
 *    row back and re-runs the real comparison.
 *  - Only reactivates the account when --activate is given.
 */
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { eq } from "drizzle-orm";
import { db } from "../server/db";
import { users } from "../shared/schema";

const scryptAsync = promisify(scrypt);
const MIN_PASSWORD_LENGTH = 8;

// Identical to hashPassword() in server/auth.ts
async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

// Identical to comparePasswords() in server/auth.ts
async function comparePasswords(supplied: string, stored: string) {
  const [hashed, salt] = stored.split(".");
  if (!hashed || !salt) return false;
  const hashedBuf = Buffer.from(hashed, "hex");
  const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
  if (hashedBuf.length !== suppliedBuf.length) return false;
  return timingSafeEqual(hashedBuf, suppliedBuf);
}

function argValue(name: string): string | undefined {
  const args = process.argv.slice(2);
  const i = args.indexOf(name);
  if (i !== -1) return args[i + 1];
  const inline = args.find((a) => a.startsWith(`${name}=`));
  return inline?.slice(name.length + 1);
}

function fail(message: string): never {
  console.error(message);
  console.error("Usage: tsx scripts/reset-password.ts --email <email> --password <password> [--activate]");
  process.exit(1);
}

async function main() {
  const email = (argValue("--email") ?? process.env.RESET_EMAIL ?? "").trim();
  const password = argValue("--password") ?? process.env.RESET_PASSWORD ?? "";
  const activate = process.argv.includes("--activate");

  if (!email) fail("An email is required (--email or RESET_EMAIL).");
  if (!password) fail("A password is required (--password or RESET_PASSWORD).");
  if (password.length < MIN_PASSWORD_LENGTH) fail(`The password must be at least ${MIN_PASSWORD_LENGTH} characters.`);

  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user) fail(`No user with email ${email} in this database.`);

  await db
    .update(users)
    .set({ password: await hashPassword(password), ...(activate ? { isActive: true } : {}), updatedAt: new Date() })
    .where(eq(users.id, user.id));

  const [check] = await db.select().from(users).where(eq(users.id, user.id));
  const ok = await comparePasswords(password, check.password);
  console.log(`user id        : ${user.id}`);
  console.log(`isActive       : ${check.isActive}${activate ? " (activated)" : ""}`);
  console.log(`password check : ${ok ? "OK" : "FAILED"}`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error("Reset failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
