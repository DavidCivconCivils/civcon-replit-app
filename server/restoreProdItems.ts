// ONE-TIME production line-item restore.
// Guarded by RUN_PROD_ITEMS_RESTORE=true. Replaces the placeholder "lot" line
// item on the restored requisitions (REQ-2026-0358..0382) with the real
// itemized breakdown extracted from the original PO/requisition PDFs.
//
// Safety: per-requisition it re-validates sum(items) == requisitions.total_amount
// against the LIVE production row before touching anything; the whole run is one
// transaction that rolls back entirely if any requisition fails validation.
//
// Delete this file, its data module, and the boot-block after a successful run.
import pkg from "pg";
const { Client } = pkg;
import { RESTORE_ITEMS } from "./restoreProdItemsData";

export async function runProdItemsRestore(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[items-restore] DATABASE_URL not set — aborting");
    return;
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  console.log("[items-restore] connected to production database");

  try {
    await client.query("BEGIN");

    let totalInserted = 0;
    for (const [reqNum, entry] of Object.entries(RESTORE_ITEMS)) {
      // Look up the live requisition by number (don't trust a stale id).
      const r = await client.query(
        "SELECT id, total_amount FROM requisitions WHERE requisition_number = $1",
        [reqNum]
      );
      if (r.rowCount !== 1) {
        throw new Error(`[items-restore] ${reqNum}: expected 1 row, got ${r.rowCount}`);
      }
      const reqId = r.rows[0].id as number;
      const liveTotal = parseFloat(r.rows[0].total_amount);

      const sum = entry.items.reduce((s, it) => s + parseFloat(it.totalPrice), 0);
      if (Math.abs(sum - liveTotal) > 0.005) {
        throw new Error(
          `[items-restore] ${reqNum}: item sum £${sum.toFixed(2)} != live total £${liveTotal.toFixed(2)} — refusing`
        );
      }

      // Remove existing (placeholder) items, insert the real ones.
      await client.query("DELETE FROM requisition_items WHERE requisition_id = $1", [reqId]);
      for (const it of entry.items) {
        await client.query(
          `INSERT INTO requisition_items
             (requisition_id, description, quantity, unit, unit_price, total_price)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [reqId, it.description, it.quantity, it.unit, it.unitPrice, it.totalPrice]
        );
        totalInserted++;
      }
      console.log(
        `[items-restore] ${reqNum} (id=${reqId}): replaced with ${entry.items.length} items, £${sum.toFixed(2)} OK [${entry.source}]`
      );
    }

    await client.query("COMMIT");
    console.log(
      `[items-restore] DONE — ${Object.keys(RESTORE_ITEMS).length} requisitions, ${totalInserted} items inserted, committed.`
    );
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[items-restore] FAILED — rolled back, no changes made:", err);
  } finally {
    await client.end();
  }
}
