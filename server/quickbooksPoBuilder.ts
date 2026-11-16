// Builds the QuickBooks PurchaseOrder payload from a portal PO. Pure: no database or network.

export interface PoBuildInput {
  po: { poNumber: string; issueDate: string | null; financialControllerNote: string | null };
  items: {
    description: string;
    quantity: string | number;
    unit: string;
    unitPrice: string | number;
    totalPrice: string | number;
    qbAccountId: string | null;
    qbClassId: string | null;
    qbTaxCodeId: string | null;
  }[];
  supplier: { name: string; qbVendorId: string | null } | null;
  project: { name: string; qbCustomerId: string | null } | null;
  deliveryAddress: string | null;
}

export interface PoBuildResult {
  payload: Record<string, unknown> | null;
  /** Human-readable reasons the PO can't be sent yet */
  missing: string[];
}

// QuickBooks limits DocNumber to 21 characters. Used both to create and to look up.
export const qbDocNumber = (poNumber: string) => poNumber.slice(0, 21);

const money = (v: string | number) => Math.round(Number(v) * 100) / 100;
const ref = (value: string) => ({ value });

function addressLines(address: string | null): Record<string, string> {
  if (!address) return {};
  const parts = address.split(/\r?\n|,/).map((p) => p.trim()).filter(Boolean).slice(0, 5);
  return Object.fromEntries(parts.map((p, i) => [`Line${i + 1}`, p]));
}

export function buildQuickBooksPurchaseOrder(input: PoBuildInput): PoBuildResult {
  const missing: string[] = [];

  if (!input.supplier?.qbVendorId) {
    missing.push(`Supplier${input.supplier ? ` "${input.supplier.name}"` : ""} is not linked to a QuickBooks vendor`);
  }
  if (!input.project?.qbCustomerId) {
    missing.push(`Project${input.project ? ` "${input.project.name}"` : ""} is not linked to a QuickBooks project`);
  }
  const uncoded = input.items.filter((i) => !i.qbAccountId).length;
  if (uncoded > 0) {
    missing.push(`${uncoded} line${uncoded === 1 ? " has" : "s have"} no expense account`);
  }
  if (input.items.length === 0) {
    missing.push("The PO has no lines");
  }
  if (missing.length > 0) return { payload: null, missing };

  const shipAddr = addressLines(input.deliveryAddress);
  const lines = input.items.map((item) => ({
    DetailType: "AccountBasedExpenseLineDetail",
    Amount: money(item.totalPrice),
    Description: `${item.description} (${Number(item.quantity)} ${item.unit} @ ${money(item.unitPrice).toFixed(2)})`.slice(0, 4000),
    AccountBasedExpenseLineDetail: {
      AccountRef: ref(item.qbAccountId!),
      CustomerRef: ref(input.project!.qbCustomerId!),
      ...(item.qbClassId && { ClassRef: ref(item.qbClassId) }),
      ...(item.qbTaxCodeId && { TaxCodeRef: ref(item.qbTaxCodeId) }),
    },
  }));

  return {
    missing,
    payload: {
      DocNumber: qbDocNumber(input.po.poNumber),
      TxnDate: input.po.issueDate ?? new Date().toISOString().slice(0, 10),
      VendorRef: ref(input.supplier!.qbVendorId!),
      // Line amounts are net; QuickBooks adds the VAT from each line's tax code.
      GlobalTaxCalculation: "TaxExcluded",
      Line: lines,
      ...(Object.keys(shipAddr).length > 0 && { ShipAddr: shipAddr }),
      // Internal note, deliberately not the vendor-facing Memo.
      ...(input.po.financialControllerNote && { PrivateNote: input.po.financialControllerNote.slice(0, 4000) }),
    },
  };
}
