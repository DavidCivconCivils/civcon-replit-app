/**
 * Read-only: lists every purchase order that has been sent to QuickBooks, so you can
 * choose which ones to move from "Category details" to "Item details".
 * Changes nothing in the database or in QuickBooks.
 *
 *   tsx scripts/list-qb-pos.ts
 *
 * Run it in the PRODUCTION shell on Replit (dev and production databases are separate).
 */
import { db } from "../server/db";
import { purchaseOrders, requisitions, requisitionItems, suppliers, projects } from "../shared/schema";
import { eq, isNotNull, inArray } from "drizzle-orm";

async function main() {
  const rows = await db
    .select({
      poNumber: purchaseOrders.poNumber,
      status: purchaseOrders.status,
      qbPoId: purchaseOrders.qbPoId,
      qbSyncStatus: purchaseOrders.qbSyncStatus,
      requisitionId: purchaseOrders.requisitionId,
      supplier: suppliers.name,
      project: projects.name,
    })
    .from(purchaseOrders)
    .innerJoin(requisitions, eq(requisitions.id, purchaseOrders.requisitionId))
    .leftJoin(suppliers, eq(suppliers.id, requisitions.supplierId))
    .leftJoin(projects, eq(projects.id, requisitions.projectId))
    .where(isNotNull(purchaseOrders.qbPoId))
    .orderBy(purchaseOrders.poNumber);

  const reqIds = [...new Set(rows.map((r) => r.requisitionId))];
  const items = reqIds.length
    ? await db.select({ requisitionId: requisitionItems.requisitionId, itemId: requisitionItems.qbItemId, accountId: requisitionItems.qbAccountId })
        .from(requisitionItems).where(inArray(requisitionItems.requisitionId, reqIds))
    : [];

  console.log(`\nPOs sent to QuickBooks: ${rows.length}\n`);
  console.log("PO number | status | QB PO Id | supplier | project | lines (with Product/Service) | account ids used");
  for (const r of rows) {
    const lines = items.filter((i) => i.requisitionId === r.requisitionId);
    const withItem = lines.filter((i) => i.itemId).length;
    const accounts = [...new Set(lines.map((i) => i.accountId).filter(Boolean))].join(",") || "-";
    console.log([r.poNumber, r.status, r.qbPoId, r.supplier ?? "-", r.project ?? "-", `${lines.length} (${withItem})`, accounts].join(" | "));
  }
  console.log("\nDone.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Listing failed:", err);
  process.exit(1);
});
