// Developer-only: requisition to PO turnaround times, for one company or all of them.
import { type Express } from "express";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { isAuthenticated } from "../auth";
import { isDeveloper } from "@shared/permissions";
import { TURNAROUND_PERIODS, summariseTurnaround, type Person, type TurnaroundPeriod, type TurnaroundRow } from "@shared/turnaround";

const querySchema = z.object({
  period: z.enum(TURNAROUND_PERIODS).default("90"),
  // "current" is the company the user is signed in to.
  company: z.union([z.enum(["current", "all"]), z.coerce.number().int().positive()]).default("current"),
});

// The user's current name, or the one stored on the record if the account is gone.
const personName = (alias: string, stored: SQL) =>
  sql`COALESCE(NULLIF(trim(concat_ws(' ', ${sql.identifier(alias)}.first_name, ${sql.identifier(alias)}.last_name)), ''), ${stored})`;

const person = (id: unknown, name: unknown): Person | null =>
  id || name ? { id: id ? String(id) : null, name: name ? String(name) : "Unknown" } : null;

async function listTurnaroundRows(period: TurnaroundPeriod, companyId: number | null): Promise<TurnaroundRow[]> {
  // The PO is "raised" when it is issued; a pending or cancelled one doesn't count.
  const result = await db.execute(sql`
    SELECT r.requested_by_id AS requester_id, ${personName("u", sql`r.requested_by_name`)} AS requester_name,
           r.contracts_approved_by_id AS cm_id, ${personName("cm", sql`r.contracts_approved_by_name`)} AS cm_name,
           r.contracts_approved_at = r.created_at AS cm_skipped,
           r.financial_controller_approved_by_id AS fc_id, ${personName("fc", sql`r.financial_controller_approved_by_name`)} AS fc_name,
           po.issued_by_id AS po_id, ${personName("pu", sql`po.issued_by_name`)} AS po_name,
           (r.delivery_date - r.created_at::date) AS lead_days,
           EXTRACT(EPOCH FROM (r.contracts_approved_at - r.created_at)) / 3600 AS cm_hours,
           EXTRACT(EPOCH FROM (r.financial_controller_approved_at - r.contracts_approved_at)) / 3600 AS fc_hours,
           EXTRACT(EPOCH FROM (po.raised_at - r.financial_controller_approved_at)) / 3600 AS po_hours
    FROM requisitions r
    LEFT JOIN users u ON u.id = r.requested_by_id
    LEFT JOIN users cm ON cm.id = r.contracts_approved_by_id
    LEFT JOIN users fc ON fc.id = r.financial_controller_approved_by_id
    LEFT JOIN LATERAL (
      SELECT COALESCE(p.issued_at, p.created_at) AS raised_at, p.issued_by_id, p.issued_by_name
      FROM purchase_orders p
      WHERE p.requisition_id = r.id AND lower(p.status) NOT IN ('pending', 'cancelled')
      ORDER BY raised_at
      LIMIT 1
    ) po ON true
    LEFT JOIN users pu ON pu.id = po.issued_by_id
    WHERE lower(r.status) <> 'cancelled'
    ${companyId === null ? sql`` : sql`AND r.company_id = ${companyId}`}
    ${period === "all" ? sql`` : sql`AND r.created_at >= now() - make_interval(days => ${Number(period)})`}`);

  // A negative gap means the record was back-dated or corrected, so it isn't a real wait.
  const wait = (value: unknown) => (value === null || Number(value) < 0 ? null : Number(value));
  return (result.rows as any[]).map((row) => ({
    requester: person(row.requester_id, row.requester_name) ?? { id: null, name: "Unknown" },
    contractsManager: person(row.cm_id, row.cm_name),
    financialController: person(row.fc_id, row.fc_name),
    poRaiser: person(row.po_id, row.po_name),
    leadDays: row.lead_days === null ? null : Number(row.lead_days),
    // A skipped contracts step isn't anyone's approval time.
    cmHours: row.cm_skipped ? null : wait(row.cm_hours),
    fcHours: wait(row.fc_hours),
    poHours: wait(row.po_hours),
  }));
}

export function registerTurnaroundRoutes(app: Express) {
  app.get('/api/dev/requisition-turnaround', isAuthenticated, async (req: any, res) => {
    // A role check, not a permission: this reads companies the user may not be linked to.
    if (!isDeveloper(req.user.role)) return res.status(403).json({ message: "Access denied" });
    const query = querySchema.safeParse(req.query);
    if (!query.success) return res.status(400).json({ message: "Invalid period or company" });
    try {
      const { period, company } = query.data;
      const companyId = company === "all" ? null : company === "current" ? Number(req.companyId) : company;
      res.json(summariseTurnaround(await listTurnaroundRows(period, companyId)));
    } catch (error) {
      console.error("Error loading requisition turnaround:", error);
      res.status(500).json({ message: "Failed to load turnaround times" });
    }
  });
}
