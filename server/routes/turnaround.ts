// Developer-only: requisition to PO turnaround times across every company.
import { type Express } from "express";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { isAuthenticated } from "../auth";
import { isDeveloper } from "@shared/permissions";
import { TURNAROUND_PERIODS, summariseTurnaround, type TurnaroundPeriod, type TurnaroundRow } from "@shared/turnaround";

const querySchema = z.object({ period: z.enum(TURNAROUND_PERIODS).default("90") });

async function listTurnaroundRows(period: TurnaroundPeriod): Promise<TurnaroundRow[]> {
  // The PO is "raised" when it is issued; a pending or cancelled one doesn't count.
  const result = await db.execute(sql`
    SELECT c.name AS company_name, r.requested_by_id AS requester_id,
           COALESCE(NULLIF(trim(concat_ws(' ', u.first_name, u.last_name)), ''), r.requested_by_name, 'Unknown') AS requester_name,
           (r.delivery_date - r.created_at::date) AS lead_days,
           EXTRACT(EPOCH FROM (r.contracts_approved_at - r.created_at)) / 3600 AS cm_hours,
           EXTRACT(EPOCH FROM (r.financial_controller_approved_at - r.contracts_approved_at)) / 3600 AS fc_hours,
           EXTRACT(EPOCH FROM (po.raised_at - r.financial_controller_approved_at)) / 3600 AS po_hours
    FROM requisitions r
    JOIN companies c ON c.id = r.company_id
    LEFT JOIN users u ON u.id = r.requested_by_id
    LEFT JOIN LATERAL (
      SELECT MIN(COALESCE(p.issued_at, p.created_at)) AS raised_at
      FROM purchase_orders p
      WHERE p.requisition_id = r.id AND lower(p.status) NOT IN ('pending', 'cancelled')
    ) po ON true
    WHERE lower(r.status) <> 'cancelled'
    ${period === "all" ? sql`` : sql`AND r.created_at >= now() - make_interval(days => ${Number(period)})`}`);

  // A negative gap means the record was back-dated or corrected, so it isn't a real wait.
  const wait = (value: unknown) => (value === null || Number(value) < 0 ? null : Number(value));
  return (result.rows as any[]).map((row) => ({
    companyName: String(row.company_name),
    requesterId: row.requester_id ?? null,
    requesterName: String(row.requester_name),
    leadDays: row.lead_days === null ? null : Number(row.lead_days),
    cmHours: wait(row.cm_hours),
    fcHours: wait(row.fc_hours),
    poHours: wait(row.po_hours),
  }));
}

export function registerTurnaroundRoutes(app: Express) {
  app.get('/api/dev/requisition-turnaround', isAuthenticated, async (req: any, res) => {
    // A role check, not a permission: this reads companies the user may not be linked to.
    if (!isDeveloper(req.user.role)) return res.status(403).json({ message: "Access denied" });
    const query = querySchema.safeParse(req.query);
    if (!query.success) return res.status(400).json({ message: "Invalid period" });
    try {
      res.json(summariseTurnaround(await listTurnaroundRows(query.data.period)));
    } catch (error) {
      console.error("Error loading requisition turnaround:", error);
      res.status(500).json({ message: "Failed to load turnaround times" });
    }
  });
}
