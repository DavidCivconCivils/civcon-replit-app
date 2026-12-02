// One rule for "is this order ready to go to QuickBooks?", used by the server (to block approval
// and PO issue) and the client. Pure: no database or network access.

export interface QbReadinessInput {
  /** The order has no supplier record (a subcontractor order, or missing) */
  supplierName: string | null;
  /** The QuickBooks vendor the order would be sent to (the order's own choice, else the supplier's link) */
  vendorId: string | null;
  projectName: string | null;
  projectQbCustomerId: string | null;
  lines: { qbItemId?: string | null; qbAccountId?: string | null }[];
}

export interface QbReadiness {
  /** QuickBooks would reject the PO, so approval/issue is blocked */
  blocking: string[];
  /** Allowed, but worth a second look */
  warnings: string[];
}

export function qbReadiness(input: QbReadinessInput): QbReadiness {
  const blocking: string[] = [];
  const warnings: string[] = [];

  if (!input.vendorId) {
    blocking.push(`Supplier${input.supplierName ? ` "${input.supplierName}"` : ""} is not linked to a QuickBooks supplier`);
  }
  if (!input.projectQbCustomerId) {
    blocking.push(`Project${input.projectName ? ` "${input.projectName}"` : ""} is not linked to a QuickBooks project`);
  }
  if (input.lines.length === 0) blocking.push("The order has no lines");

  input.lines.forEach((line, i) => {
    if (!line.qbItemId && !line.qbAccountId) {
      blocking.push(`Line ${i + 1} has no Product/Service`);
    } else if (!line.qbItemId) {
      warnings.push(`Line ${i + 1} uses a Category, not a Product/Service`);
    }
  });

  return { blocking, warnings };
}
