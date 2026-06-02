/**
 * Bulletproof password reset — run INSIDE Replit shell where DATABASE_URL is set.
 *
 *   tsx scripts/reset-password.ts <email> <newPassword>
 *
 * If no args are given it resets the two default dev accounts to CivconDev2024!.
 *
 * Why this works when raw-SQL resets fail:
 *  - It uses the SAME scrypt hashing the login path uses (server/auth.ts).
 *  - It writes through the app's OWN Neon connection (server/db.ts -> DATABASE_URL),
 *    so it can't land in a different database than the one login reads.
 *  - It reads the row back and re-runs the real comparison, proving login will pass.
 */
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { eq } from "drizzle-orm";
import { db } from "../server/db";
import { users } from "../shared/schema";

const scryptAsync = promisify(scrypt);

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

async function resetOne(email: string, newPassword: string) {
  const normalizedEmail = email.trim();
  console.log(`\n=== ${normalizedEmail} ===`);

  const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail));
  if (!user) {
    console.log(`  ✗ No user with that email in THIS database (DATABASE_URL).`);
    return;
  }

  console.log(`  user id : ${user.id}`);
  console.log(`  isActive: ${user.isActive}`);

  const hashed = await hashPassword(newPassword);
  await db
    .update(users)
    .set({ password: hashed, isActive: true, updatedAt: new Date() })
    .where(eq(users.id, user.id));

  // Read back from the DB and run the real verification
  const [check] = await db.select().from(users).where(eq(users.id, user.id));
  const ok = await comparePasswords(newPassword, check.password);
  console.log(`  stored format ok : ${check.password.includes(".") ? "yes (hash.salt)" : "NO"}`);
  console.log(`  isActive now     : ${check.isActive}`);
  console.log(`  login will pass  : ${ok ? "✓ YES" : "✗ NO"}`);
  if (ok) console.log(`  -> Log in with: ${normalizedEmail} / ${newPassword}`);
}

async function main() {
  const [, , emailArg, passwordArg] = process.argv;

  const targets: Array<[string, string]> =
    emailArg && passwordArg
      ? [[emailArg, passwordArg]]
      : [
          ["david.miguel@civconcivils.co.uk", "CivconDev2024!"],
          ["admin@civconcivils.co.uk", "CivconDev2024!"],
        ];

  for (const [email, password] of targets) {
    await resetOne(email, password);
  }
  console.log("\nDone.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Reset failed:", err);
  process.exit(1);
});
