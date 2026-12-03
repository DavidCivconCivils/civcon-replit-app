// QuickBooks coding on the PO and requisition edit screens: what is still missing, and
// what gets saved. Pure, so it can be tested without a browser.

import { activeOnly, type QbActiveLists } from "../../../shared/qbReadiness";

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

/** Which of a line's coding fields were filled in from a suggestion and not yet touched. */
export interface SuggestedFields { code?: boolean; class?: boolean; vat?: boolean }

export interface LineSuggestionResult {
  itemId: string | null;
  accountId: string | null;
  classId: string | null;
  taxCodeId: string | null;
}

/**
 * Fills only the blank fields of a line from a suggestion; coding already on the line is never
 * touched. Returns the patch to apply and which fields it filled (to mark them "Suggested").
 */
export function applySuggestion(line: LineCoding, s: LineSuggestionResult): { patch: LineCoding; fields: SuggestedFields } {
  const patch: LineCoding = {};
  const fields: SuggestedFields = {};
  if (!line.qbItemId && !line.qbAccountId) {
    // A line the user has switched to one type only takes a suggestion of that type
    const type = line.qbType;
    if (s.itemId && (!type || type === "product")) {
      Object.assign(patch, { qbType: "product", qbItemId: s.itemId, qbAccountId: null });
      fields.code = true;
    } else if (s.accountId && (!type || type === "category")) {
      Object.assign(patch, { qbType: "category", qbAccountId: s.accountId, qbItemId: null });
      fields.code = true;
    }
  }
  if (!line.qbClassId && s.classId) { patch.qbClassId = s.classId; fields.class = true; }
  if (!line.qbTaxCodeId && s.taxCodeId) { patch.qbTaxCodeId = s.taxCodeId; fields.vat = true; }
  return { patch, fields };
}

/** Drops the "Suggested" mark from every field a user edit touched. */
export function withoutSuggestedMarks(marks: SuggestedFields | undefined, edit: LineCoding): SuggestedFields | undefined {
  if (!marks) return marks;
  const next = { ...marks };
  if ("qbItemId" in edit || "qbAccountId" in edit || "qbType" in edit) delete next.code;
  if ("qbClassId" in edit) delete next.class;
  if ("qbTaxCodeId" in edit) delete next.vat;
  return next;
}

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
  /** What is active in QuickBooks; codes outside these count as missing */
  lists?: QbActiveLists;
  lines: (LineCoding & { key: string })[];
}

export function attentionItems({ noSupplier, supplierNeedsVendor, projectNeedsLink, hasClasses, lists = {}, lines }: AttentionInput): AttentionItem[] {
  const items: AttentionItem[] = [];
  if (noSupplier) items.push({ label: "Choose a supplier", targetId: SUPPLIER_FIELD_ID, required: true });
  if (supplierNeedsVendor) items.push({ label: "Choose the QuickBooks supplier", targetId: SUPPLIER_FIELD_ID, required: true });
  if (projectNeedsLink) items.push({ label: "Link the project to QuickBooks", targetId: PROJECT_FIELD_ID, required: true });
  lines.forEach((saved, index) => {
    const type = purchaseTypeOf(saved);
    const line = activeOnly(saved, lists);
    const name = `Line ${index + 1}`;
    if (!(type === "product" ? line.qbItemId : line.qbAccountId)) {
      items.push({ label: `${name} needs a ${type === "product" ? "Product/Service" : "Category"}`, targetId: codeFieldId(line.key, "code"), required: true });
    }
    if (hasClasses && !line.qbClassId) items.push({ label: `${name} has no Class`, targetId: codeFieldId(line.key, "class"), required: true });
    // A company with no VAT codes at all has none to choose
    if (!line.qbTaxCodeId && lists.taxCodes?.size !== 0) items.push({ label: `${name} has no VAT code`, targetId: codeFieldId(line.key, "vat"), required: true });
  });
  return items;
}
