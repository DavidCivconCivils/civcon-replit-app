// QuickBooks coding on the PO and requisition edit screens: what is still missing, and
// what gets saved. Pure, so it can be tested without a browser.

export type PurchaseType = "product" | "category";

export interface LineCoding {
  /** Which picker the line shows. Only used on screen; never saved. */
  qbType?: PurchaseType;
  qbItemId?: string | null;
  qbAccountId?: string | null;
  qbClassId?: string | null;
  qbTaxCodeId?: string | null;
}

export const purchaseTypeOf = (line: LineCoding): PurchaseType =>
  line.qbType ?? (!line.qbItemId && line.qbAccountId ? "category" : "product");

/** Switching type clears the other side, so a line posts only one way. */
export const switchPurchaseType = (type: PurchaseType): LineCoding =>
  type === "product" ? { qbType: type, qbAccountId: null } : { qbType: type, qbItemId: null };

/** The coding fields to send for a line. All four are sent, so clearing one is saved. */
export function codingPayload(line: LineCoding) {
  const product = purchaseTypeOf(line) === "product";
  return {
    qbItemId: product ? line.qbItemId ?? null : null,
    qbAccountId: product && line.qbItemId ? null : line.qbAccountId ?? null,
    qbClassId: line.qbClassId ?? null,
    qbTaxCodeId: line.qbTaxCodeId ?? null,
  };
}

/** The first line's coding as a patch for the other lines ("Copy line 1 to all"). */
export const copyableCoding = (line: LineCoding): LineCoding => ({
  qbType: purchaseTypeOf(line),
  qbItemId: line.qbItemId ?? null,
  qbAccountId: line.qbAccountId ?? null,
  qbClassId: line.qbClassId ?? null,
  qbTaxCodeId: line.qbTaxCodeId ?? null,
});

export interface SupplierChoice {
  vendorId: string | null;
  linkSupplier: boolean;
}

/** A saved one-off choice shows unticked; a fresh choice starts ticked. */
export const initialSupplierChoice = (orderVendorId: string | null | undefined): SupplierChoice =>
  ({ vendorId: orderVendorId ?? null, linkSupplier: !orderVendorId });

/**
 * What to send as `qbVendor`: undefined leaves things alone, null removes a one-off choice.
 * `supplierVendorId` is the QuickBooks supplier the portal supplier is linked to, if any.
 */
export function supplierChoicePayload(
  choice: SupplierChoice,
  savedOrderVendorId: string | null | undefined,
  supplierVendorId: string | null | undefined,
): { vendorId: string; linkSupplier: boolean } | null | undefined {
  // A linked supplier needs a save only to re-link it, or to drop a one-off choice
  if (supplierVendorId && (!choice.vendorId || choice.vendorId === supplierVendorId)) {
    return savedOrderVendorId ? null : undefined;
  }
  if (choice.vendorId) {
    const unchanged = !choice.linkSupplier && choice.vendorId === savedOrderVendorId;
    return unchanged ? undefined : { vendorId: choice.vendorId, linkSupplier: choice.linkSupplier };
  }
  return savedOrderVendorId ? null : undefined;
}

export const codeFieldId = (key: string, field: "code" | "class" | "vat") => `qb-line-${key}-${field}`;
export const SUPPLIER_FIELD_ID = "qb-supplier";
export const PROJECT_FIELD_ID = "qb-project";

export interface AttentionItem {
  label: string;
  /** Element to jump to */
  targetId: string;
  /** QuickBooks rejects the PO without it; the others are recommended */
  required: boolean;
}

interface AttentionInput {
  /** The order has no supplier at all */
  noSupplier?: boolean;
  supplierNeedsVendor: boolean;
  projectNeedsLink: boolean;
  /** A company that doesn't track Classes has none to choose */
  hasClasses: boolean;
  lines: (LineCoding & { key: string })[];
}

export function attentionItems({ noSupplier, supplierNeedsVendor, projectNeedsLink, hasClasses, lines }: AttentionInput): AttentionItem[] {
  const items: AttentionItem[] = [];
  if (noSupplier) items.push({ label: "Choose a supplier", targetId: SUPPLIER_FIELD_ID, required: true });
  if (supplierNeedsVendor) items.push({ label: "Choose the QuickBooks supplier", targetId: SUPPLIER_FIELD_ID, required: true });
  if (projectNeedsLink) items.push({ label: "Link the project to QuickBooks", targetId: PROJECT_FIELD_ID, required: true });
  lines.forEach((line, index) => {
    const name = `Line ${index + 1}`;
    const type = purchaseTypeOf(line);
    if (!(type === "product" ? line.qbItemId : line.qbAccountId)) {
      items.push({ label: `${name} needs a ${type === "product" ? "Product/Service" : "Category"}`, targetId: codeFieldId(line.key, "code"), required: true });
    }
    if (hasClasses && !line.qbClassId) items.push({ label: `${name} has no Class`, targetId: codeFieldId(line.key, "class"), required: false });
    if (!line.qbTaxCodeId) items.push({ label: `${name} has no VAT code`, targetId: codeFieldId(line.key, "vat"), required: false });
  });
  return items;
}
