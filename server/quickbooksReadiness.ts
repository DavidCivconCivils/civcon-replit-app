// Blocks approving or issuing an order that QuickBooks would reject: supplier not linked to a
// QuickBooks vendor, project not linked, or lines with no Product/Service. Only applies while
// the company is connected to QuickBooks.
import { suppliers, projects, requisitions, requisitionItems, quickbooksTokens } from "@shared/schema";
import type { Requisition } from "@shared/schema";
import { qbReadiness, type QbLine, type QbReadiness } from "@shared/qbReadiness";
import { fetchActiveLists } from "./quickbooksLists";
import { txDb as db } from "./dbTransaction";
import { eq, and } from "drizzle-orm";
import { currentCompanyId as cid } from "./companyContext";
import { effectiveQbVendorId, editedLineProblems } from "./quickbooksCoding";

export type CodingOverride = QbLine & { itemId: number };

async function isConnected(): Promise<boolean> {
  const [token] = await db.select({ id: quickbooksTokens.id }).from(quickbooksTokens)
    .where(eq(quickbooksTokens.companyId, cid())).limit(1);
  return !!token;
}

/**
 * What stops this requisition's order going to QuickBooks. null when the company isn't
 * connected (nothing is enforced). `coding` is coding submitted with this request that isn't saved yet.
 */
export async function requisitionQbReadiness(requisition: Requisition, coding: CodingOverride[] = []): Promise<QbReadiness | null> {
  if (!(await isConnected())) return null;

  const [lists, items, supplierRows, projectRows] = await Promise.all([
    fetchActiveLists(),
    db.select().from(requisitionItems).where(eq(requisitionItems.requisitionId, requisition.id)).orderBy(requisitionItems.id),
    requisition.supplierId
      ? db.select().from(suppliers).where(and(eq(suppliers.id, requisition.supplierId), eq(suppliers.companyId, cid())))
      : Promise.resolve([]),
    db.select().from(projects).where(and(eq(projects.id, requisition.projectId), eq(projects.companyId, cid()))),
  ]);
  const supplier = supplierRows[0];
  const project = projectRows[0];
  const submitted = new Map(coding.map((c) => [c.itemId, c]));

  return qbReadiness({
    supplierName: supplier?.name ?? null,
    vendorId: effectiveQbVendorId(requisition.qbVendorId, supplier?.qbVendorId),
    projectName: project?.name ?? null,
    projectQbCustomerId: project?.qbCustomerId ?? null,
    lines: items.map((item) => submitted.get(item.id) ?? item),
    lists,
  });
}

/** The 400 body to send when the order isn't ready, or null when it can go ahead. */
export async function qbBlockResponse(requisition: Requisition, coding: CodingOverride[] = [], action = "approved") {
  const readiness = await requisitionQbReadiness(requisition, coding);
  if (!readiness || readiness.blocking.length === 0) return null;
  return {
    message: `This order can't be ${action} yet: ${readiness.blocking.join("; ")}.`,
    code: "QB_NOT_READY",
    missing: readiness.blocking,
  };
}

/**
 * The same block for a PO edit, which replaces the lines after approval and issue have
 * already checked them. Returns the 400 body, or null when the lines can be saved.
 */
export async function qbEditedLinesBlock(requisition: Requisition, items: Parameters<typeof editedLineProblems>[1]) {
  // Subcontractor orders aren't sent to QuickBooks.
  if (requisition.subcontractorId || !(await isConnected())) return null;
  const [lists, previous] = await Promise.all([
    fetchActiveLists(),
    db.select().from(requisitionItems).where(eq(requisitionItems.requisitionId, requisition.id)).orderBy(requisitionItems.id),
  ]);
  const missing = editedLineProblems(previous, items, lists);
  if (missing.length === 0) return null;
  return { message: `This order can't be saved yet: ${missing.join("; ")}.`, code: "QB_NOT_READY", missing };
}
