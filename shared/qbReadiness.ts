// One rule for "is this order ready to go to QuickBooks?", used by the server (to block approval
// and PO issue) and the client. Pure: no database or network access.

export interface QbLine {
  qbItemId?: string | null;
  qbAccountId?: string | null;
  qbClassId?: string | null;
  qbTaxCodeId?: string | null;
}

/**
 * The ids currently active in QuickBooks. A list left undefined couldn't be loaded, so codes
 * of that kind can't be checked and are taken as they are.
 */
export interface QbActiveLists {
  items?: ReadonlySet<string>;
  accounts?: ReadonlySet<string>;
  classes?: ReadonlySet<string>;
  taxCodes?: ReadonlySet<string>;
}

const FIELDS = [
  ["qbItemId", "items"],
  ["qbAccountId", "accounts"],
  ["qbClassId", "classes"],
  ["qbTaxCodeId", "taxCodes"],
] as const;

/** The line with every code that is no longer active in QuickBooks blanked. */
export function activeOnly<L extends QbLine>(line: L, lists: QbActiveLists): L {
  const next = { ...line };
  for (const [field, list] of FIELDS) {
    const id = next[field];
    if (id && lists[list] && !lists[list]!.has(id)) next[field] = null;
  }
  return next;
}

/** What QuickBooks would reject about one line, worded to follow "Line 2". */
export function lineProblems(line: QbLine, lists: QbActiveLists = {}): string[] {
  const live = activeOnly(line, lists);
  const problems: string[] = [];
  const gone = (field: keyof QbLine) => !!line[field] && !live[field];

  if (!live.qbItemId && !live.qbAccountId) {
    problems.push(gone("qbItemId") || gone("qbAccountId")
      ? "has a Product/Service or account that is no longer active in QuickBooks"
      : "has no Product/Service");
  }
  // A company that doesn't track Classes (or charge VAT) has none to choose.
  // Classes are only required once we know the company has them.
  if (!live.qbClassId && lists.classes?.size) {
    problems.push(gone("qbClassId") ? "has a Class that is no longer active in QuickBooks" : "has no Class");
  }
  if (!live.qbTaxCodeId && lists.taxCodes?.size !== 0) {
    problems.push(gone("qbTaxCodeId") ? "has a VAT code that is no longer active in QuickBooks" : "has no VAT code");
  }
  return problems;
}

export interface QbReadinessInput {
  /** The order has no supplier record (a subcontractor order, or missing) */
  supplierName: string | null;
  /** The QuickBooks vendor the order would be sent to (the order's own choice, else the supplier's link) */
  vendorId: string | null;
  projectName: string | null;
  projectQbCustomerId: string | null;
  lines: QbLine[];
  lists?: QbActiveLists;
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
    blocking.push(...lineProblems(line, input.lists).map((p) => `Line ${i + 1} ${p}`));
    const live = activeOnly(line, input.lists ?? {});
    if (!live.qbItemId && live.qbAccountId) {
      warnings.push(`Line ${i + 1} uses a Category, not a Product/Service`);
    }
  });

  return { blocking, warnings };
}
