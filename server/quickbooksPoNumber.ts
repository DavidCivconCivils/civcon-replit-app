// Suggests the next PO number for the current company by looking at its latest POs in
// QuickBooks and in the portal. Never throws: a QuickBooks problem just means the portal
// numbers are used on their own.
import { storage } from "./storage";
import { runQuery, qbString } from "./quickbooks";
import { qbDocNumber } from "./quickbooksPoBuilder";
import { nextPoNumber } from "./poNumberSequence";

export interface PoNumberSuggestion {
  suggested: string | null;
  source: "quickbooks" | "portal" | null;
}

// Newest first. Returns null if QuickBooks is not connected or the call fails.
async function recentQuickBooksNumbers(): Promise<string[] | null> {
  try {
    if (!(await storage.getQuickBooksTokens())) return null;
    const res = await runQuery(
      "SELECT DocNumber FROM PurchaseOrder ORDERBY MetaData.CreateTime DESC MAXRESULTS 20",
    );
    const rows: Array<{ DocNumber?: string }> = res?.QueryResponse?.PurchaseOrder ?? [];
    return rows.map((r) => r.DocNumber ?? "").filter(Boolean);
  } catch (error) {
    console.error("Could not read PO numbers from QuickBooks:", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function suggestNextPoNumber(): Promise<PoNumberSuggestion> {
  const [qb, portal] = await Promise.all([recentQuickBooksNumbers(), storage.getRecentPoNumbers(200)]);

  // The last PO created in QuickBooks decides the next number; the portal's last PO is the
  // fallback when QuickBooks is not connected or has nothing to continue from.
  const fromQb = qb ? nextPoNumber(qb) : null;
  if (fromQb) return { suggested: fromQb, source: "quickbooks" };
  const fromPortal = nextPoNumber(portal);
  return fromPortal ? { suggested: fromPortal, source: "portal" } : { suggested: null, source: null };
}

// True if QuickBooks already has a PO with this number. Fails open (false) on any error.
export async function poNumberUsedInQuickBooks(poNumber: string): Promise<boolean> {
  try {
    if (!(await storage.getQuickBooksTokens())) return false;
    const res = await runQuery(
      `SELECT Id FROM PurchaseOrder WHERE DocNumber = '${qbString(qbDocNumber(poNumber))}'`,
    );
    return (res?.QueryResponse?.PurchaseOrder ?? []).length > 0;
  } catch (error) {
    console.error("Could not check PO number in QuickBooks:", error instanceof Error ? error.message : error);
    return false;
  }
}
