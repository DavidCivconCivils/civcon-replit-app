// Data access for the QuickBooks PO push: what to send, where to record the outcome,
// the Financial Controller's line coding, and the supplier/project links.
import { suppliers, projects, requisitions, requisitionItems, purchaseOrders, quickbooksTokens } from "@shared/schema";
import type { PurchaseOrder, RequisitionItem, Supplier, Project } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and, desc, inArray, isNotNull, ne, or } from "drizzle-orm";
import { currentCompanyId as cid } from "../companyContext";
import { deliveryDisplay } from "@shared/delivery";
import { effectiveQbVendorId, type QbVendorChoice } from "../quickbooksCoding";

export interface PoSyncContext {
  po: PurchaseOrder;
  items: RequisitionItem[];
  supplier: Supplier | null;
  project: Project | null;
  deliveryAddress: string | null;
  requisitionNumber: string;
  /** The PO is for a subcontractor rather than a supplier */
  forSubcontractor: boolean;
}

// Everything needed to build the QuickBooks PO, scoped to the current company.
export async function getPoSyncContext(poId: number): Promise<PoSyncContext | null> {
  const [row] = await db
    .select({ po: purchaseOrders, requisition: requisitions })
    .from(purchaseOrders)
    .innerJoin(requisitions, eq(requisitions.id, purchaseOrders.requisitionId))
    .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.companyId, cid())));
  if (!row) return null;

  const items = await db
    .select()
    .from(requisitionItems)
    .where(eq(requisitionItems.requisitionId, row.requisition.id))
    .orderBy(requisitionItems.id);

  const [supplier] = row.requisition.supplierId
    ? await db.select().from(suppliers).where(and(eq(suppliers.id, row.requisition.supplierId), eq(suppliers.companyId, cid())))
    : [];
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, row.requisition.projectId), eq(projects.companyId, cid())));

  return {
    po: row.po,
    items,
    supplier: supplier ? { ...supplier, qbVendorId: effectiveQbVendorId(row.requisition.qbVendorId, supplier.qbVendorId) } : null,
    project: project ?? null,
    deliveryAddress: deliveryDisplay(row.requisition.deliveryMethod).hasAddress ? row.requisition.deliveryAddress ?? null : null,
    requisitionNumber: row.requisition.requisitionNumber,
    forSubcontractor: !row.requisition.supplierId && !!row.requisition.subcontractorId,
  };
}

// manual = someone entered it in QuickBooks themselves
export type QbSyncStatus = "not_sent" | "sent" | "failed" | "skipped" | "manual";

/** True once this company has a QuickBooks connection, or has ever sent a PO to one. */
export async function companyUsesQuickBooks(): Promise<boolean> {
  const [token] = await db.select({ id: quickbooksTokens.id }).from(quickbooksTokens)
    .where(eq(quickbooksTokens.companyId, cid())).limit(1);
  if (token) return true;
  const [sent] = await db.select({ id: purchaseOrders.id }).from(purchaseOrders)
    .where(and(eq(purchaseOrders.companyId, cid()), isNotNull(purchaseOrders.qbPoId))).limit(1);
  return !!sent;
}

export async function markPoQuickBooksSync(
  poId: number,
  update: { status: QbSyncStatus; qbPoId?: string | null; error?: string | null },
): Promise<void> {
  await db
    .update(purchaseOrders)
    .set({
      qbSyncStatus: update.status,
      qbSyncError: update.error ?? null,
      qbSyncedAt: update.status === "sent" ? new Date() : null,
      ...(update.qbPoId !== undefined && { qbPoId: update.qbPoId }),
    })
    .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.companyId, cid())));
}

export interface ItemCodingInput {
  itemId: number;
  qbItemId?: string | null;
  qbAccountId: string | null;
  qbClassId: string | null;
  qbTaxCodeId: string | null;
}

// Saves the FC's coding onto the requisition's items. Only items that belong to the
// requisition are touched, so an id from another requisition is ignored.
export async function saveItemCoding(requisitionId: number, coding: ItemCodingInput[]): Promise<void> {
  if (coding.length === 0) return;
  const owned = await db
    .select({ id: requisitionItems.id })
    .from(requisitionItems)
    .where(and(eq(requisitionItems.requisitionId, requisitionId), inArray(requisitionItems.id, coding.map((c) => c.itemId))));
  const ownedIds = new Set(owned.map((r) => r.id));

  for (const c of coding) {
    if (!ownedIds.has(c.itemId)) continue;
    await db
      .update(requisitionItems)
      .set({ qbItemId: c.qbItemId ?? null, qbAccountId: c.qbAccountId, qbClassId: c.qbClassId, qbTaxCodeId: c.qbTaxCodeId })
      .where(eq(requisitionItems.id, c.itemId));
  }
}

// Coding the portal itself has recorded on this supplier's earlier requisitions, newest first.
export async function getSupplierCodingHistory(supplierId: number, limit = 200) {
  return db
    .select({
      itemId: requisitionItems.qbItemId,
      accountId: requisitionItems.qbAccountId,
      classId: requisitionItems.qbClassId,
      taxCodeId: requisitionItems.qbTaxCodeId,
    })
    .from(requisitionItems)
    .innerJoin(requisitions, eq(requisitions.id, requisitionItems.requisitionId))
    .where(and(
      eq(requisitions.supplierId, supplierId),
      eq(requisitions.companyId, cid()),
      or(isNotNull(requisitionItems.qbAccountId), isNotNull(requisitionItems.qbItemId)),
    ))
    .orderBy(desc(requisitionItems.id))
    .limit(limit);
}

// Every coded line the company has recorded, newest first: the pool that per-line
// suggestions (same wording, same supplier, same project) are drawn from.
export async function getCodingHistory(limit = 1000) {
  return db
    .select({
      description: requisitionItems.description,
      supplierId: requisitions.supplierId,
      projectId: requisitions.projectId,
      itemId: requisitionItems.qbItemId,
      accountId: requisitionItems.qbAccountId,
      classId: requisitionItems.qbClassId,
      taxCodeId: requisitionItems.qbTaxCodeId,
    })
    .from(requisitionItems)
    .innerJoin(requisitions, eq(requisitions.id, requisitionItems.requisitionId))
    .where(and(
      eq(requisitions.companyId, cid()),
      or(isNotNull(requisitionItems.qbAccountId), isNotNull(requisitionItems.qbItemId)),
    ))
    .orderBy(desc(requisitionItems.id))
    .limit(limit);
}

export async function getSupplierQbVendorId(supplierId: number): Promise<string | null> {
  const [row] = await db
    .select({ qbVendorId: suppliers.qbVendorId })
    .from(suppliers)
    .where(and(eq(suppliers.id, supplierId), eq(suppliers.companyId, cid())));
  return row?.qbVendorId ?? null;
}

// Suppliers still in use (not inactive), for matching against QuickBooks vendors.
export async function listSuppliersForMatching() {
  return db
    .select({ id: suppliers.id, name: suppliers.name, email: suppliers.email, qbVendorId: suppliers.qbVendorId })
    .from(suppliers)
    .where(and(eq(suppliers.companyId, cid()), ne(suppliers.status, "inactive")));
}

export async function getSupplierForQb(supplierId: number) {
  const [row] = await db
    .select({ id: suppliers.id, name: suppliers.name, email: suppliers.email, qbVendorId: suppliers.qbVendorId })
    .from(suppliers)
    .where(and(eq(suppliers.id, supplierId), eq(suppliers.companyId, cid())));
  return row ?? null;
}

export async function setSupplierQbVendor(supplierId: number, vendorId: string | null): Promise<void> {
  await db
    .update(suppliers)
    .set({ qbVendorId: vendorId })
    .where(and(eq(suppliers.id, supplierId), eq(suppliers.companyId, cid())));
}

// Applies the QuickBooks supplier chosen while editing a requisition or PO.
export async function applyQbVendorChoice(requisitionId: number, supplierId: number | null, choice: QbVendorChoice): Promise<void> {
  if (choice === undefined || !supplierId) return;
  if (choice?.linkSupplier) await setSupplierQbVendor(supplierId, choice.vendorId);
  await db
    .update(requisitions)
    .set({ qbVendorId: choice && !choice.linkSupplier ? choice.vendorId : null })
    .where(and(eq(requisitions.id, requisitionId), eq(requisitions.companyId, cid())));
}

export async function getProjectForQb(projectId: number) {
  const [row] = await db
    .select({ id: projects.id, name: projects.name, contractNumber: projects.contractNumber, qbprojref: projects.qbprojref, qbCustomerId: projects.qbCustomerId })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.companyId, cid())));
  return row ?? null;
}

// Pass the QuickBooks full name to also keep the project form's QB Project Ref in step.
export async function setProjectQbCustomer(projectId: number, customerId: string, fullName?: string): Promise<void> {
  await db
    .update(projects)
    .set({ qbCustomerId: customerId, ...(fullName ? { qbprojref: fullName } : {}) })
    .where(and(eq(projects.id, projectId), eq(projects.companyId, cid())));
}
