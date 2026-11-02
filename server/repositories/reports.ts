// Spend and status reports.
import { projects, requisitions, purchaseOrders } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and, desc, sql } from "drizzle-orm";
import { currentCompanyId as cid } from "../companyContext";
import { issuedPo } from "./common";
import { PurchaseOrderStorage } from "./purchaseOrders";

export class ReportStorage extends PurchaseOrderStorage {
  // Report operations
  async getProjectExpenditures(): Promise<{ projectId: number, projectName: string, totalAmount: string }[]> {
    return db.select({
      projectId: projects.id,
      projectName: projects.name,
      totalAmount: sql<string>`SUM(${purchaseOrders.totalAmount})::text`
    })
    .from(purchaseOrders)
    .innerJoin(requisitions, eq(purchaseOrders.requisitionId, requisitions.id))
    .innerJoin(projects, eq(requisitions.projectId, projects.id))
    .where(and(eq(purchaseOrders.companyId, cid()), issuedPo()))
    .groupBy(projects.id, projects.name)
    .orderBy(desc(sql`SUM(${purchaseOrders.totalAmount})`));
  }

  async getTopProjectsBySpend(limit: number = 5): Promise<{ projectId: number, projectName: string, totalSpend: number }[]> {
    // The current month in UK time (local-midnight dates turned to ISO shifted a day in summer).
    const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
    const monthStart = `${month}-01`;
    const nextMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 10);

    const result = await db.execute(sql`
      SELECT
        p.id as project_id,
        p.name as project_name,
        COALESCE(SUM(CAST(po.total_amount AS NUMERIC)), 0) as total_spend
      FROM projects p
      LEFT JOIN requisitions r ON r.project_id = p.id
      LEFT JOIN purchase_orders po ON po.requisition_id = r.id
        AND po.status = 'issued'
        AND po.issue_date >= ${monthStart}
        AND po.issue_date < ${nextMonth}
      WHERE p.company_id = ${cid()}
      GROUP BY p.id, p.name
      HAVING COALESCE(SUM(CAST(po.total_amount AS NUMERIC)), 0) > 0
      ORDER BY total_spend DESC
      LIMIT ${limit}
    `);

    return result.rows.map((row: any) => ({
      projectId: Number(row.project_id),
      projectName: row.project_name,
      totalSpend: Number(row.total_spend),
    }));
  }

  async getMonthlyPurchaseTrend(): Promise<{ month: string, totalAmount: string, orderCount: number }[]> {
    return db.select({
      month: sql<string>`TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`,
      totalAmount: sql<string>`SUM(${purchaseOrders.totalAmount})::text`,
      orderCount: sql<number>`COUNT(*)`
    })
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.companyId, cid()), issuedPo(), sql`${purchaseOrders.issueDate} IS NOT NULL`))
    .groupBy(sql`TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`)
    .orderBy(sql`TO_CHAR(${purchaseOrders.issueDate}, 'YYYY-MM')`);
  }
}
