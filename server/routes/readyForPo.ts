// Requisitions waiting for a PO, in the active company or all of the user's companies.
import { type Express } from "express";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { isAuthenticated } from "../auth";
import { can, requirePermission, requireAnyPermission } from "../permissions";
import { getUserCompanySummaries } from "../companies";
import { READY_FOR_PO_PAGE_SIZE, type ReadyForPoRow } from "@shared/readyForPo";

const querySchema = z.object({
  scope: z.enum(["all", "current"]).default("all"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

/**
 * One page of the queue, soonest needed first then longest waiting (compareByNeededBy).
 * The caller must pass only companies the user is linked to.
 */
async function listReadyForPo(companyIds: number[], requestedById: string | null, page: number) {
  if (!companyIds.length) return { requisitions: [] as ReadyForPoRow[], totalCount: 0 };
  const where = sql`
    r.company_id IN (${sql.join(companyIds.map((id) => sql`${id}`), sql`, `)})
    AND lower(r.status) = 'financial_controller_approved'
    ${requestedById ? sql`AND r.requested_by_id = ${requestedById}` : sql``}`;
  const [count, result] = await Promise.all([
    db.execute(sql`SELECT COUNT(*)::int AS total FROM requisitions r WHERE ${where}`),
    db.execute(sql`
      SELECT r.id, r.company_id, c.name AS company_name, r.requisition_number, p.name AS project_name,
             COALESCE(s.name, sc.name) AS supplier_name, r.request_date::text AS request_date,
             r.delivery_date::text AS delivery_date, r.total_amount::text AS total_amount,
             r.financial_controller_note,
             COALESCE(r.financial_controller_approved_at, r.updated_at, r.created_at) AS since
      FROM requisitions r
      JOIN companies c ON c.id = r.company_id
      LEFT JOIN projects p ON p.id = r.project_id
      LEFT JOIN suppliers s ON s.id = r.supplier_id
      LEFT JOIN subcontractors sc ON sc.id = r.subcontractor_id
      WHERE ${where}
      ORDER BY r.delivery_date ASC NULLS LAST, since ASC NULLS LAST, r.id ASC
      LIMIT ${READY_FOR_PO_PAGE_SIZE} OFFSET ${(page - 1) * READY_FOR_PO_PAGE_SIZE}`),
  ]);
  const requisitions: ReadyForPoRow[] = (result.rows as any[]).map((row) => ({
    id: Number(row.id),
    companyId: Number(row.company_id),
    companyName: String(row.company_name),
    requisitionNumber: String(row.requisition_number),
    projectName: row.project_name ?? null,
    supplierName: row.supplier_name ?? null,
    requestDate: row.request_date ?? null,
    deliveryDate: row.delivery_date ?? null,
    totalAmount: String(row.total_amount),
    financialControllerNote: row.financial_controller_note ?? null,
    since: row.since ? new Date(row.since).toISOString() : null,
  }));
  return { requisitions, totalCount: Number((count.rows[0] as any)?.total ?? 0) };
}

export function registerReadyForPoRoutes(app: Express) {
  app.get('/api/requisitions/ready-for-po', isAuthenticated, requirePermission('purchase_orders.create'), requireAnyPermission('requisitions.view_own', 'requisitions.view_all'), async (req: any, res) => {
    const query = querySchema.safeParse(req.query);
    if (!query.success) return res.status(400).json({ message: "Invalid scope or page" });
    try {
      const { scope, page } = query.data;
      // Both scopes start from the user's own memberships, so no other company can be read.
      const linked = (await getUserCompanySummaries(req.user.id, req.user.role ?? null)).map((c) => c.id);
      const companyIds = scope === "all" ? linked : linked.filter((id) => id === req.companyId);
      const ownOnly = (await can(req.user, 'requisitions.view_all')) ? null : String(req.user.id);
      const result = await listReadyForPo(companyIds, ownOnly, page);
      res.json({ ...result, page, pageSize: READY_FOR_PO_PAGE_SIZE });
    } catch (error) {
      console.error("Error loading requisitions ready for PO:", error);
      res.status(500).json({ message: "Failed to load requisitions ready for PO" });
    }
  });
}
