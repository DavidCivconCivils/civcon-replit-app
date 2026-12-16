// Builds the QuickBooks PurchaseOrder payload from a portal PO. Pure: no database or network.

export interface PoBuildInput {
  po: { poNumber: string; issueDate: string | null };
  items: {
    description: string;
    quantity: string | number;
    unit: string;
    unitPrice: string | number;
    totalPrice: string | number;
    qbItemId?: string | null;
    qbAccountId: string | null;
    qbClassId: string | null;
    qbTaxCodeId: string | null;
  }[];
  supplier: { name: string; qbVendorId: string | null } | null;
  project: { name: string; qbCustomerId: string | null } | null;
  deliveryAddress: string | null;
  /** The company has VAT codes, so every line needs one */
  requireVat?: boolean;
  /** Portal requisition number, and the QuickBooks PO custom field to put it in (if the company has one) */
  requisition?: { number: string; customFieldId: string | null };
}

// Finds the company's enabled PO custom field that looks like a requisition number
// (e.g. "Requisition No.", "Req #") in QuickBooks Preferences. Returns its DefinitionId.
export function findRequisitionCustomField(prefs: any): string | null {
  try {
    const groups = prefs?.VendorAndPurchasesPrefs?.POCustomField;
    if (!Array.isArray(groups)) return null;
    for (const group of groups) {
      for (const field of group?.CustomField ?? []) {
        const name = String(field?.Name ?? "");
        const match = /^PurchasePrefs\.PurchaseCustomName(\d)$/.exec(name);
        if (!match) continue;
        const label = String(field?.StringValue ?? "");
        if (!/requisition|\breq\b/i.test(label)) continue;
        const enabled = (group.CustomField as any[]).some(
          (f) => f?.Name === `PurchasePrefs.UsePurchaseCustom${match[1]}` && f?.BooleanValue === true,
        );
        if (enabled) return match[1];
      }
    }
  } catch {
    // fall through
  }
  return null;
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

/**
 * The full update QuickBooks expects: what it holds now with the portal's changes on top, so
 * things only set in QuickBooks (memo, other custom fields, accounts) survive.
 */
export function mergeQuickBooksPurchaseOrder(existing: any, changes: Record<string, any>): Record<string, unknown> {
  const merged: Record<string, any> = { ...existing, ...changes, Id: existing.Id, SyncToken: existing.SyncToken, sparse: false };
  if (existing.PrivateNote) merged.PrivateNote = existing.PrivateNote;
  if (changes.CustomField) {
    const ours = new Set(changes.CustomField.map((f: any) => f.DefinitionId));
    merged.CustomField = [...(existing.CustomField ?? []).filter((f: any) => !ours.has(f.DefinitionId)), ...changes.CustomField];
  }
  // QuickBooks works the totals out again from the new lines.
  if (changes.Line) {
    delete merged.TxnTaxDetail;
    delete merged.TotalAmt;
  }
  delete merged.MetaData;
  return merged;
}

export function buildQuickBooksPurchaseOrder(input: PoBuildInput): PoBuildResult {
  const missing: string[] = [];

  if (!input.supplier?.qbVendorId) {
    missing.push(`Supplier${input.supplier ? ` "${input.supplier.name}"` : ""} is not linked to a QuickBooks vendor`);
  }
  if (!input.project?.qbCustomerId) {
    missing.push(`Project${input.project ? ` "${input.project.name}"` : ""} is not linked to a QuickBooks project`);
  }
  const uncoded = input.items.filter((i) => !i.qbItemId && !i.qbAccountId).length;
  if (uncoded > 0) {
    missing.push(`${uncoded} line${uncoded === 1 ? " has" : "s have"} no Product/Service or expense account`);
  }
  const noVat = input.requireVat ? input.items.filter((i) => !i.qbTaxCodeId).length : 0;
  if (noVat > 0) {
    missing.push(`${noVat} line${noVat === 1 ? " has" : "s have"} no VAT code`);
  }
  if (input.items.length === 0) {
    missing.push("The PO has no lines");
  }
  if (missing.length > 0) return { payload: null, missing };

  const shipAddr = addressLines(input.deliveryAddress);
  const lines = input.items.map((item) => {
    const shared = {
      CustomerRef: ref(input.project!.qbCustomerId!),
      ...(item.qbClassId && { ClassRef: ref(item.qbClassId) }),
      ...(item.qbTaxCodeId && { TaxCodeRef: ref(item.qbTaxCodeId) }),
    };
    // A Product/Service puts the line under "Item details" with QTY and RATE filled in.
    if (item.qbItemId) {
      return {
        DetailType: "ItemBasedExpenseLineDetail",
        Amount: money(item.totalPrice),
        Description: item.description.slice(0, 4000),
        ItemBasedExpenseLineDetail: {
          ItemRef: ref(item.qbItemId),
          Qty: Number(item.quantity),
          UnitPrice: money(item.unitPrice),
          ...shared,
        },
      };
    }
    return {
      DetailType: "AccountBasedExpenseLineDetail",
      Amount: money(item.totalPrice),
      Description: `${item.description} (${Number(item.quantity)} ${item.unit} @ ${money(item.unitPrice).toFixed(2)})`.slice(0, 4000),
      AccountBasedExpenseLineDetail: { AccountRef: ref(item.qbAccountId!), ...shared },
    };
  });

  return {
    missing,
    payload: {
      DocNumber: qbDocNumber(input.po.poNumber),
      TxnDate: input.po.issueDate ?? new Date().toISOString().slice(0, 10),
      VendorRef: ref(input.supplier!.qbVendorId!),
      // Line amounts are net; QuickBooks adds the VAT from each line's tax code.
      GlobalTaxCalculation: "TaxExcluded",
      Line: lines,
      ...(input.requisition?.customFieldId && input.requisition.number && {
        CustomField: [{
          DefinitionId: input.requisition.customFieldId,
          Type: "StringType",
          StringValue: input.requisition.number.slice(0, 31),
        }],
      }),
      ...(Object.keys(shipAddr).length > 0 && { ShipAddr: shipAddr }),
      // QuickBooks shows PrivateNote as the PO's "Memo" box (internal, not vendor-facing).
      ...(input.requisition?.number && { PrivateNote: input.requisition.number.slice(0, 4000) }),
    },
  };
}
