// Blocks approving or issuing an order that QuickBooks would reject: supplier not linked to a
// QuickBooks vendor, project not linked, or lines with no Product/Service. Only applies while
// the company is connected to QuickBooks.
import { suppliers, projects, requisitions, requisitionItems, quickbooksTokens } from "@shared/schema";
import type { Requisition } from "@shared/schema";
import { qbReadiness, type QbReadiness } from "@shared/qbReadiness";
import { txDb as db } from "./dbTransaction";
import { eq, and } from "drizzle-orm";
import { currentCompanyId as cid } from "./companyContext";
import { effectiveQbVendorId } from "./quickbooksCoding";

export interface CodingOverride {
  itemId: number;
  qbItemId?: string | null;
  qbAccountId?: string | null;
}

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

  const [items, supplierRows, projectRows] = await Promise.all([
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
    lines: items.map((item) => {
      const c = submitted.get(item.id);
      return c ? { qbItemId: c.qbItemId ?? null, qbAccountId: c.qbAccountId ?? null } : item;
    }),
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
