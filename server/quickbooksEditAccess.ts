import { can } from "./permissions";

/** Who may set QuickBooks coding and the order's QuickBooks supplier while editing. */
export async function canCodeForQuickBooks(user: Parameters<typeof can>[0]): Promise<boolean> {
  return (await can(user, "quickbooks.push")) || (await can(user, "quickbooks.manage"));
}
