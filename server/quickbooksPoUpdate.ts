// Carries a portal edit through to the PO already in QuickBooks. Never throws: a failure is
// returned to whoever saved, and flagged on the PO so it isn't forgotten.
import { qbRequest, QuickBooksNotConnectedError } from "./quickbooks";
import { mergeQuickBooksPurchaseOrder, qbDocNumber } from "./quickbooksPoBuilder";
import { buildPurchaseOrderPayload, failureText, refreshAfterQuickBooksChange } from "./quickbooksPurchaseOrders";
import { getPoSyncContext } from "./repositories/quickbooksSync";
import { setPoReview } from "./repositories/quickbooksCatchUp";

export interface QbUpdateResult {
  updated: boolean;
  error?: string;
}

export async function updateQuickBooksPurchaseOrder(poId: number): Promise<QbUpdateResult> {
  let error: string;
  try {
    const ctx = await getPoSyncContext(poId);
    if (!ctx?.po.qbPoId) return { updated: false };

    const existing = (await qbRequest("GET", `purchaseorder/${encodeURIComponent(ctx.po.qbPoId)}`))?.PurchaseOrder;
    if (!existing) throw new Error("The purchase order could not be found in QuickBooks");
    // After a reconnect to a different company file, the stored id could be someone else's PO.
    if (existing.DocNumber !== qbDocNumber(ctx.po.poNumber)) {
      throw new Error(`The linked QuickBooks order is numbered ${existing.DocNumber ?? "differently"}, so it was left alone`);
    }
    // Replacing the lines of a billed PO would detach the bill from it.
    if (existing.LinkedTxn?.length) throw new Error("It has already been billed in QuickBooks");

    let changes: Record<string, unknown> = { POStatus: "Closed" };
    if (ctx.po.status !== "cancelled") {
      const { payload, missing } = await buildPurchaseOrderPayload(ctx);
      if (!payload) throw new Error(missing.join("; "));
      changes = payload;
    }
    await qbRequest("POST", "purchaseorder", { body: mergeQuickBooksPurchaseOrder(existing, changes) });

    await setPoReview(poId, null);
    refreshAfterQuickBooksChange();
    return { updated: true };
  } catch (cause) {
    error = cause instanceof QuickBooksNotConnectedError ? "QuickBooks isn't connected" : failureText(cause);
  }

  console.error(`QuickBooks PO ${poId} not updated:`, error);
  await setPoReview(poId, "mismatch", `The last change wasn't made in QuickBooks: ${error}. Save the PO again to retry, or change it in QuickBooks.`)
    .catch((e) => console.error("Could not record QuickBooks failure:", e));
  refreshAfterQuickBooksChange();
  return { updated: false, error };
}
