// Pure checks on a QuickBooks PurchaseOrder found for a portal PO: does it match, and is
// there another one that looks like the same order. No database or network.

export interface QbPoRecord {
  Id: string;
  DocNumber?: string;
  TxnDate?: string;
  TotalAmt?: number | string;
  VendorRef?: { value?: string };
  Line?: any[];
}

const pence = (v: string | number | null | undefined) => Math.round(Number(v ?? 0) * 100);
const money = (p: number) => (p / 100).toFixed(2);

// Net total of the expense lines (excludes VAT and the subtotal line QuickBooks adds).
export function qbLineTotalPence(po: QbPoRecord): number {
  return (po.Line ?? [])
    .filter((l) => l?.DetailType === "ItemBasedExpenseLineDetail" || l?.DetailType === "AccountBasedExpenseLineDetail")
    .reduce((sum, l) => sum + pence(l.Amount), 0);
}

function qbExpenseLines(po: QbPoRecord): any[] {
  return (po.Line ?? []).filter((l) => l?.DetailType === "ItemBasedExpenseLineDetail" || l?.DetailType === "AccountBasedExpenseLineDetail");
}

/** What differs between the portal PO and the one found in QuickBooks. Empty = they agree. */
export function comparePoToQuickBooks(
  portal: { lines: { totalPrice: string | number }[]; qbCustomerId: string | null },
  qb: QbPoRecord,
): string[] {
  const differences: string[] = [];
  const portalTotal = portal.lines.reduce((sum, l) => sum + pence(l.totalPrice), 0);
  const qbTotal = qbLineTotalPence(qb);
  if (portalTotal !== qbTotal) differences.push(`total is £${money(qbTotal)} in QuickBooks, £${money(portalTotal)} here`);
  const qbLines = qbExpenseLines(qb);
  if (qbLines.length !== portal.lines.length) {
    differences.push(`${qbLines.length} line${qbLines.length === 1 ? "" : "s"} in QuickBooks, ${portal.lines.length} here`);
  }
  if (portal.qbCustomerId) {
    const customers = new Set(qbLines
      .map((l) => (l.ItemBasedExpenseLineDetail ?? l.AccountBasedExpenseLineDetail)?.CustomerRef?.value)
      .filter(Boolean));
    if (customers.size > 0 && !(customers.size === 1 && customers.has(portal.qbCustomerId))) {
      differences.push("project/customer is different in QuickBooks");
    }
  }
  return differences;
}

const DAY_MS = 86_400_000;

/**
 * Another QuickBooks PO that looks like this order: same vendor, same net total and a date
 * within a week. `exceptId` is the PO we just linked or created.
 */
export function findPossibleDuplicate(
  candidates: QbPoRecord[],
  order: { vendorId: string; totalPence: number; date: string | null },
  exceptId: string,
): QbPoRecord | null {
  const when = order.date ? Date.parse(order.date) : NaN;
  return candidates.find((po) => {
    if (po.Id === exceptId || po.VendorRef?.value !== order.vendorId) return false;
    if (qbLineTotalPence(po) !== order.totalPence && pence(po.TotalAmt) !== order.totalPence) return false;
    if (Number.isNaN(when) || !po.TxnDate) return true;
    return Math.abs(Date.parse(po.TxnDate) - when) <= 7 * DAY_MS;
  }) ?? null;
}
