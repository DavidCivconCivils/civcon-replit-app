// Sends an issued portal PO to the current company's QuickBooks file as a Purchase Order.
// Never throws: the outcome is recorded on the PO (sent / failed / skipped) so Finance
// can see it and retry.
import { createHash } from "crypto";
import { storage } from "./storage";
import { invalidateCache } from "./middleware/caching";
import { invalidateOutstanding } from "./outstanding";
import { qbRequest, runQuery, qbString, fetchQuickBooksCustomers, describeQuickBooksError, QuickBooksNotConnectedError } from "./quickbooks";
import { fetchTaxCodes } from "./quickbooksLists";
import { buildQuickBooksPurchaseOrder, qbDocNumber, findRequisitionCustomField } from "./quickbooksPoBuilder";
import { pickAdoptablePo } from "./quickbooksCoding";
import { readableQbError } from "@shared/quickbooksFlag";
import { getPoSyncContext, markPoQuickBooksSync, setProjectQbCustomer, type PoSyncContext, type QbSyncStatus } from "./repositories/quickbooksSync";

export interface QbSyncResult {
  status: QbSyncStatus;
  qbPoId?: string;
  error?: string;
}

/** Drops cached PO lists and counts so flags update at once, including after background sends. */
export function refreshAfterQuickBooksChange(): void {
  invalidateCache("/api/purchase-orders");
  invalidateOutstanding();
  (global as any).broadcast?.({ type: "purchase_order_updated" });
}

// Stops a double-click (or the create and issue hooks) sending the same PO twice at once.
const inFlight = new Set<number>();

export function failureText(error: unknown): string {
  const d = describeQuickBooksError(error);
  // Only the extracted detail: the raw axios error carries bearer tokens.
  return [readableQbError(d.fault ?? d.message), d.hint].filter(Boolean).join(" — ").slice(0, 1000);
}

/** The QuickBooks form of a portal PO, or the reasons it can't be sent. */
export async function buildPurchaseOrderPayload(ctx: PoSyncContext) {
  // A project picked before project IDs were stored only has its QuickBooks name.
  let customerId = ctx.project?.qbCustomerId ?? null;
  if (ctx.project && !customerId && ctx.project.qbprojref) {
    const wanted = ctx.project.qbprojref.trim().toLowerCase();
    const found = (await fetchQuickBooksCustomers()).find((c) => c.fullName.trim().toLowerCase() === wanted);
    if (found) {
      customerId = found.id;
      await setProjectQbCustomer(ctx.project.id, found.id);
    }
  }

  // Fill a "requisition" PO custom field if this company has one. Never blocks the send.
  let customFieldId: string | null = null;
  try {
    const prefs = await runQuery("SELECT * FROM Preferences");
    customFieldId = findRequisitionCustomField(prefs?.QueryResponse?.Preferences?.[0]);
  } catch (error) {
    console.error("Could not read QuickBooks PO custom fields:", error instanceof Error ? error.message : error);
  }

  // If the VAT codes can't be read, leave it to QuickBooks to judge.
  const taxCodes = await fetchTaxCodes().catch(() => []);

  return buildQuickBooksPurchaseOrder({
    requireVat: taxCodes.length > 0,
    requisition: { number: ctx.requisitionNumber, customFieldId },
    po: ctx.po,
    items: ctx.items,
    supplier: ctx.supplier,
    project: ctx.project && { name: ctx.project.name, qbCustomerId: customerId },
    deliveryAddress: ctx.deliveryAddress,
  });
}

export async function syncPurchaseOrderToQuickBooks(poId: number): Promise<QbSyncResult> {
  if (inFlight.has(poId)) return { status: "not_sent", error: "A send is already in progress" };
  inFlight.add(poId);
  try {
    const ctx = await getPoSyncContext(poId);
    if (!ctx) return { status: "failed", error: "Purchase order not found" };
    if (ctx.po.qbPoId) return { status: "sent", qbPoId: ctx.po.qbPoId };
    // Someone already entered it in QuickBooks; sending it too would duplicate it.
    if (ctx.po.qbSyncStatus === "manual") return { status: "manual" };
    // Only issued POs go to QuickBooks: not pending ones, and not cancelled ones.
    if (ctx.po.status !== "issued") {
      return { status: "failed", error: `Only issued purchase orders can be sent to QuickBooks (this one is ${ctx.po.status}).` };
    }

    if (!(await storage.getQuickBooksTokens())) {
      await markPoQuickBooksSync(poId, { status: "skipped" });
      return { status: "skipped" };
    }

    // Subcontractors have no QuickBooks vendor link yet, so these stay a manual entry.
    if (ctx.forSubcontractor) {
      const error = "Subcontractor orders are not sent to QuickBooks yet. Enter this one in QuickBooks by hand.";
      await markPoQuickBooksSync(poId, { status: "skipped", error });
      return { status: "skipped", error };
    }

    const { payload, missing } = await buildPurchaseOrderPayload(ctx);
    if (!payload) {
      const error = missing.join("; ");
      await markPoQuickBooksSync(poId, { status: "failed", error });
      return { status: "failed", error };
    }

    // If an earlier attempt created it but we never recorded the Id, adopt it, don't duplicate.
    // Same number alone isn't enough: it must be this supplier's PO.
    const existing = await runQuery(
      `SELECT * FROM PurchaseOrder WHERE DocNumber = '${qbString(qbDocNumber(ctx.po.poNumber))}'`,
    );
    let qbPoId: string | undefined = pickAdoptablePo(existing?.QueryResponse?.PurchaseOrder ?? [], ctx.supplier!.qbVendorId!) ?? undefined;

    if (!qbPoId) {
      // QuickBooks ignores a repeat of the same request id, so a double-send (even from two
      // server instances) can't create two POs. The hash changes with the payload, so a
      // corrected retry after a rejection isn't mistaken for a repeat.
      const requestid = `po${poId}-${createHash("sha1").update(JSON.stringify(payload)).digest("hex").slice(0, 16)}`;
      const created = await qbRequest("POST", "purchaseorder", { body: payload, query: { requestid } });
      qbPoId = created?.PurchaseOrder?.Id ? String(created.PurchaseOrder.Id) : undefined;
      if (!qbPoId) throw new Error("QuickBooks accepted the request but returned no purchase order Id");
    }

    await markPoQuickBooksSync(poId, { status: "sent", qbPoId: String(qbPoId) });
    return { status: "sent", qbPoId: String(qbPoId) };
  } catch (error) {
    if (error instanceof QuickBooksNotConnectedError) {
      await markPoQuickBooksSync(poId, { status: "skipped" }).catch(() => {});
      return { status: "skipped" };
    }
    const text = failureText(error);
    console.error(`QuickBooks PO ${poId} not sent:`, text);
    await markPoQuickBooksSync(poId, { status: "failed", error: text }).catch((e) =>
      console.error("Could not record QuickBooks failure:", e));
    return { status: "failed", error: text };
  } finally {
    inFlight.delete(poId);
    refreshAfterQuickBooksChange();
  }
}
