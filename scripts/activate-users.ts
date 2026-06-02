/**
 * Reactivate user accounts — run on Replit (Shell).
 *
 *   tsx scripts/activate-users.ts            # reactivate ALL users
 *   tsx scripts/activate-users.ts a@x.com b@x.com   # only these emails
 *
 * Sets isActive=true. Does NOT touch passwords. Reports before/after counts.
 * A bulk write had set is_active=false on every account, blocking all logins.
 */
import { eq, inArray } from "drizzle-orm";
import { db } from "../server/db";
import { users } from "../shared/schema";

async function main() {
  const emailArgs = process.argv.slice(2).map((e) => e.trim()).filter(Boolean);

  const before = await db.select().from(users);
  const inactiveBefore = before.filter((u) => u.isActive === false || u.isActive == null);
  console.log(`Users total: ${before.length}`);
  console.log(`Inactive (false/null) before: ${inactiveBefore.length}`);

  if (emailArgs.length > 0) {
    console.log(`Targeting: ${emailArgs.join(", ")}`);
    await db.update(users).set({ isActive: true }).where(inArray(users.email, emailArgs));
  } else {
    console.log("Targeting: ALL users");
    // update every row
    for (const u of before) {
      await db.update(users).set({ isActive: true }).where(eq(users.id, u.id));
    }
  }

  const after = await db.select().from(users);
  const stillInactive = after.filter((u) => u.isActive === false || u.isActive == null);
  console.log(`\nInactive after: ${stillInactive.length}`);
  for (const u of after) {
    console.log(`  ${u.email}  isActive=${JSON.stringify(u.isActive)}`);
  }
  console.log("\nDone. All listed accounts with isActive=true can now log in with their existing passwords.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Activation failed:", err);
  process.exit(1);
});
