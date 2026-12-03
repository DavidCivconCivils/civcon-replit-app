// QuickBooks reference lists (accounts, classes, VAT codes, vendors) for the current
// company, plus coding suggestions from past transactions.
import { activeOnly, type QbActiveLists } from "@shared/qbReadiness";
import { queryAll, runQuery, qbString, qbRequest } from "./quickbooks";
import { currentCompanyId } from "./companyContext";
import { extractQbLines, tallyCoding, type CodedLine, type CodingSuggestion, type QbVendorRef } from "./quickbooksCoding";
import { suggestLines, type LineSuggestion } from "./quickbooksSuggest";
import { getCodingHistory, getProjectForQb, getSupplierCodingHistory, getSupplierQbVendorId } from "./repositories/quickbooksSync";

export interface QbOption {
  id: string;
  name: string;
}

// Reference lists change rarely and cost several API calls, so keep them briefly.
// Keyed by company: each company has its own QuickBooks file.
const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; data: unknown }>();

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const fullKey = `${currentCompanyId()}:${key}`;
  const hit = cache.get(fullKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data as T;
  const data = await load();
  cache.set(fullKey, { at: Date.now(), data });
  return data;
}

// Called after a link or disconnect so a different file never serves stale lists.
export function clearQuickBooksListCache(companyId = currentCompanyId()): void {
  for (const key of cache.keys()) {
    if (key.startsWith(`${companyId}:`)) cache.delete(key);
  }
}

const byName = (a: QbOption, b: QbOption) => a.name.localeCompare(b.name);

export const fetchClasses = () =>
  cached("classes", async (): Promise<QbOption[]> =>
    (await queryAll("Class", "Active = true"))
      .map((c) => ({ id: String(c.Id), name: c.FullyQualifiedName ?? c.Name }))
      .sort(byName));

export const fetchExpenseAccounts = () =>
  cached("accounts", async (): Promise<QbOption[]> =>
    (await queryAll("Account", "Active = true AND AccountType IN ('Expense', 'Cost of Goods Sold', 'Other Expense')"))
      .map((a) => ({
        id: String(a.Id),
        name: `${a.AcctNum ? `${a.AcctNum} ` : ""}${a.FullyQualifiedName ?? a.Name}`,
      }))
      .sort(byName));

// Products/Services a PO line can be booked to (Item details in QuickBooks).
export const fetchItems = () =>
  cached("items", async (): Promise<QbOption[]> =>
    (await queryAll("Item", "Active = true"))
      .filter((i) => ["NonInventory", "Service", "Inventory"].includes(i.Type))
      .map((i) => ({ id: String(i.Id), name: i.FullyQualifiedName ?? i.Name }))
      .sort(byName));

export const fetchTaxCodes = () =>
  cached("taxcodes", async (): Promise<QbOption[]> => {
    const all = await queryAll("TaxCode", "Active = true");
    // Purchase-side codes carry a purchase tax rate list; sales-only codes don't.
    const purchase = all.filter((t) => (t.PurchaseTaxRateList?.TaxRateDetail ?? []).length > 0);
    return (purchase.length > 0 ? purchase : all)
      .map((t) => ({ id: String(t.Id), name: t.Name }))
      .sort(byName);
  });

/** The active ids in each coding list. A list QuickBooks won't give us right now is left out. */
export async function fetchActiveLists(): Promise<QbActiveLists> {
  const ids = (load: () => Promise<QbOption[]>) =>
    load().then((list) => new Set(list.map((o) => o.id))).catch(() => undefined);
  const [items, accounts, classes, taxCodes] = await Promise.all(
    [fetchItems, fetchExpenseAccounts, fetchClasses, fetchTaxCodes].map(ids));
  return { items, accounts, classes, taxCodes };
}

export const fetchVendors = () =>
  cached("vendors", async (): Promise<QbVendorRef[]> =>
    (await queryAll("Vendor", "Active = true"))
      .map((v) => ({
        id: String(v.Id),
        name: v.DisplayName ?? v.CompanyName ?? "",
        email: v.PrimaryEmailAddr?.Address ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)));

// Creates the supplier as a vendor in QuickBooks and returns it. If a vendor with the
// same name already exists it is reused, so a duplicate is never created.
export async function createQuickBooksVendor(supplier: { name: string; email?: string | null }): Promise<QbVendorRef> {
  clearQuickBooksListCache(); // compare against QuickBooks as it is right now
  const name = supplier.name.trim();
  const existing = (await fetchVendors()).find((v) => v.name.trim().toLowerCase() === name.toLowerCase());
  if (existing) return existing;

  const email = supplier.email?.trim();
  const data = await qbRequest("POST", "vendor", {
    body: {
      DisplayName: name.slice(0, 100),
      CompanyName: name.slice(0, 50),
      ...(email && { PrimaryEmailAddr: { Address: email } }),
    },
  });
  const created = data?.Vendor;
  if (!created?.Id) throw new Error("QuickBooks did not return the new vendor");
  clearQuickBooksListCache();
  return { id: String(created.Id), name: created.DisplayName ?? name, email: email || null };
}

const HISTORY_SIZE = 50;

// Coding the supplier has used before. The portal's own history wins; QuickBooks history
// fills the gaps (and covers suppliers the portal has never coded for).
// Lines from the supplier's recent QuickBooks bills, purchases and POs, newest first.
async function fetchVendorQbLines(supplierId: number) {
  const vendorId = await getSupplierQbVendorId(supplierId);
  const txns: any[] = [];
  if (vendorId) {
    // Each entity is best-effort: a query QuickBooks rejects must not lose the others.
    const queries: [string, string][] = [
      ["Bill", `VendorRef = '${qbString(vendorId)}'`],
      ["PurchaseOrder", `VendorRef = '${qbString(vendorId)}'`],
      ["Purchase", `EntityRef = '${qbString(vendorId)}'`],
    ];
    for (const [entity, where] of queries) {
      try {
        const data = await runQuery(
          `SELECT * FROM ${entity} WHERE ${where} ORDERBY MetaData.CreateTime DESC MAXRESULTS ${HISTORY_SIZE}`,
        );
        txns.push(...(data?.QueryResponse?.[entity] ?? []));
      } catch (error) {
        console.warn(`QuickBooks ${entity} history unavailable for suggestions:`, (error as Error)?.message);
      }
    }
  }
  return extractQbLines(txns);
}

// Coding the supplier has used before. The portal's own history wins; QuickBooks history
// fills the gaps (and covers suppliers the portal has never coded for).
export async function suggestCoding(supplierId: number): Promise<CodingSuggestion> {
  const portal = await getSupplierCodingHistory(supplierId);
  return tallyCoding(portal, await fetchVendorQbLines(supplierId));
}

// Per-line suggestions for an order: each line from what the same wording was coded to
// before, and Class from the project. QuickBooks history is only fetched when the
// portal's own history leaves something blank.
export async function suggestLineCoding(
  supplierId: number | null,
  projectId: number | null,
  lines: { key: string; description: string }[],
): Promise<LineSuggestion[]> {
  const [history, project] = await Promise.all([
    getCodingHistory(),
    projectId ? getProjectForQb(projectId) : Promise.resolve(null),
  ]);
  let classes: QbOption[] = [];
  try { classes = await fetchClasses(); } catch { /* prefix rule is optional */ }

  // Never suggest a code that has since been made inactive; older history can then fill the gap.
  const active = await fetchActiveLists();
  const live = <T extends CodedLine>(l: T): T => {
    const c = activeOnly({ qbItemId: l.itemId, qbAccountId: l.accountId, qbClassId: l.classId, qbTaxCodeId: l.taxCodeId }, active);
    return { ...l, itemId: c.qbItemId, accountId: c.qbAccountId, classId: c.qbClassId, taxCodeId: c.qbTaxCodeId };
  };
  const liveHistory = history.map(live);
  const run = (qbLines: CodedLine[]) =>
    suggestLines({ lines, history: liveHistory, qbLines: qbLines.map(live), supplierId, project, classes });
  const local = run([]);
  const incomplete = local.some((s) => !(s.itemId || s.accountId) || !s.taxCodeId);
  if (!supplierId || !incomplete) return local;
  return run(await fetchVendorQbLines(supplierId));
}
