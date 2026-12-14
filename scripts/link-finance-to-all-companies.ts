/**
 * Give accounts staff access to every active company, so no company's orders are missed.
 * "Accounts staff" are active users who can raise POs or approve financially (by default:
 * finance, financial controller and admin). Only adds links; never removes any.
 *
 *   tsx scripts/link-finance-to-all-companies.ts            # dry run: prints what would be added
 *   tsx scripts/link-finance-to-all-companies.ts --apply    # writes the links
 *
 * Uses the app's own connection (server/db.ts): DEV_DATABASE_URL, or DATABASE_URL when
 * NODE_ENV=production.
 */
import { db } from "../server/db";
import { userCompanies, users } from "../shared/schema";
import { COMPANY_STAFF_PERMISSIONS, getAllUserCompanyIds, listActiveCompanySummaries } from "../server/companies";
import { activeUsersWithPermission } from "../server/permissions";

async function main() {
  const apply = process.argv.includes("--apply");
  const [allUsers, companies, memberships] = await Promise.all([
    db.select().from(users),
    listActiveCompanySummaries(),
    getAllUserCompanyIds(),
  ]);
  const staff = await activeUsersWithPermission(allUsers, COMPANY_STAFF_PERMISSIONS);

  const missing: { userId: string; companyId: number }[] = [];
  for (const user of staff) {
    const linked = new Set(memberships.get(user.id) ?? []);
    for (const company of companies) {
      if (linked.has(company.id)) continue;
      missing.push({ userId: user.id, companyId: company.id });
      console.log(`${apply ? "Adding" : "Would add"}: ${user.email} (${user.role}) -> ${company.name}`);
    }
  }

  console.log(`${staff.length} accounts users, ${companies.length} active companies, ${missing.length} missing links.`);
  if (!apply) {
    console.log("Dry run: nothing was written. Re-run with --apply to add these links.");
  } else if (missing.length > 0) {
    await db.insert(userCompanies).values(missing).onConflictDoNothing();
    console.log("Links added.");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Linking failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
