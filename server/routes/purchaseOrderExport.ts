// Itemised purchase order data for the Excel export: one row per PO line, with everything known about the order.
import { type Express } from "express";
import { sql } from "drizzle-orm";
import { storage } from "../storage";
import { isAuthenticated } from "../auth";
import { txDb as db } from "../dbTransaction";
import { currentCompanyId } from "../companyContext";
import { can } from "../permissions";
import { visiblePurchaseOrders } from "./shared";

/** The latest email attempt for each PO in the current company. */
async function latestEmails() {
  const result = await db.execute(sql`
    SELECT DISTINCT ON (entity_id) entity_id, status, "to", sent_at
    FROM email_logs
    WHERE email_type = 'purchase_order' AND entity_id IS NOT NULL AND company_id = ${currentCompanyId()}
    ORDER BY entity_id, sent_at DESC NULLS LAST`);
  return new Map((result.rows as any[]).map((row) => [Number(row.entity_id), row]));
}

export function registerPurchaseOrderExportRoutes(app: Express) {
  app.get('/api/purchase-orders/export-items', isAuthenticated, async (req: any, res) => {
    try {
      const authorizedOrders = await visiblePurchaseOrders(await storage.getPurchaseOrdersEnriched(), req.user);

      const orderIds = typeof req.query.ids === 'string' && req.query.ids
        ? req.query.ids.split(',').map((id: string) => parseInt(id)).filter((id: number) => !isNaN(id))
        : null;
      const orders = orderIds
        ? authorizedOrders.filter((po: any) => orderIds.includes(po.id))
        : authorizedOrders;

      // As on screen, delivery status is only for people who can email POs.
      const emails = (await can(req.user, 'purchase_orders.email')) ? await latestEmails() : null;

      const requisitionIds: number[] = Array.from(new Set(orders.map((po: any) => po.requisitionId)));
      const requisitions = new Map(await Promise.all(requisitionIds.map(async (id) => {
        const [requisition, items] = await Promise.all([storage.getRequisition(id), storage.getRequisitionItems(id)]);
        return [id, { requisition, items }] as const;
      })));

      res.json(orders.flatMap((po: any) => {
        const { requisition, items = [] } = requisitions.get(po.requisitionId) ?? {};
        const email = emails?.get(po.id);
        return items.map((item) => ({
          po,
          requisition: requisition ?? null,
          item,
          email: email ? { status: email.status, to: email.to, sentAt: email.sent_at } : null,
        }));
      }));
    } catch (error) {
      console.error("Error fetching itemized purchase order data:", error);
      res.status(500).json({ message: "Failed to fetch itemized purchase order data" });
    }
  });
}
