// After QuickBooks has been disconnected: finds which issued POs are already in QuickBooks
// (typed in by hand), links them, flags any that differ, then sends the rest. A PO's own
// DocNumber + vendor decides a match; a similar-looking PO is only ever a warning.
import { storage } from "./storage";
import { runQuery, qbString, QuickBooksNotConnectedError, describeQuickBooksError } from "./quickbooks";
import { qbDocNumber } from "./quickbooksPoBuilder";
import { pickAdoptablePo } from "./quickbooksCoding";
import { comparePoToQuickBooks, findPossibleDuplicate, type QbPoRecord } from "./quickbooksCompare";
import { syncPurchaseOrderToQuickBooks, refreshAfterQuickBooksChange } from "./quickbooksPurchaseOrders";
import { getPoSyncContext, markPoQuickBooksSync } from "./repositories/quickbooksSync";
import { listUnsentPoIds, setPoReview, getCompanyQbState, setCompanyQbRealm, setLastCheck } from "./repositories/quickbooksCatchUp";
import { currentCompanyId, runWithCompany } from "./companyContext";
import type { QbCheckSummary } from "@shared/quickbooksFlag";

const running = new Set<number>();
export const isCatchUpRunning = (companyId: number) => running.has(companyId);

// QuickBooks caps one query at 1000 rows; keep the IN list modest too.
const BATCH = 40;

async function findByDocNumbers(docNumbers: string[]): Promise<Map<string, QbPoRecord[]>> {
  const found = new Map<string, QbPoRecord[]>();
  for (let i = 0; i < docNumbers.length; i += BATCH) {
    const list = docNumbers.slice(i, i + BATCH).map((d) => `'${qbString(d)}'`).join(", ");
    const res = await runQuery(`SELECT * FROM PurchaseOrder WHERE DocNumber IN (${list}) MAXRESULTS 1000`);
    for (const po of (res?.QueryResponse?.PurchaseOrder ?? []) as QbPoRecord[]) {
      const key = po.DocNumber ?? "";
      found.set(key, [...(found.get(key) ?? []), po]);
    }
  }
  return found;
}

async function looksDuplicated(vendorId: string, date: string | null, totalPence: number, exceptId: string): Promise<boolean> {
  const from = date ? new Date(Date.parse(date) - 7 * 86_400_000).toISOString().slice(0, 10) : null;
  const to = date ? new Date(Date.parse(date) + 7 * 86_400_000).toISOString().slice(0, 10) : null;
  const res = await runQuery(
    `SELECT * FROM PurchaseOrder WHERE VendorRef = '${qbString(vendorId)}'${from ? ` AND TxnDate >= '${from}' AND TxnDate <= '${to}'` : ""} MAXRESULTS 200`,
  );
  return !!findPossibleDuplicate((res?.QueryResponse?.PurchaseOrder ?? []) as QbPoRecord[], { vendorId, totalPence, date }, exceptId);
}

/** Runs the check for the current company. Safe to call twice: a second call is ignored. */
export async function runQuickBooksCatchUp(): Promise<QbCheckSummary | null> {
  const companyId = currentCompanyId();
  if (running.has(companyId)) return null;
  running.add(companyId);
  const summary: QbCheckSummary = { at: new Date().toISOString(), linked: 0, sent: 0, needYou: 0 };
  try {
    const tokens = await storage.getQuickBooksTokens();
    if (!tokens) return null;
    await setCompanyQbRealm(tokens.realmId);

    const ids = await listUnsentPoIds();
    const contexts = (await Promise.all(ids.map((id) => getPoSyncContext(id)))).filter((c) => !!c);
    const sendable = contexts.filter((c) => !c.forSubcontractor && c.supplier?.qbVendorId);
    const found = await findByDocNumbers(sendable.map((c) => qbDocNumber(c.po.poNumber)));

    for (const ctx of contexts) {
      const vendorId = ctx.supplier?.qbVendorId ?? null;
      const matches = found.get(qbDocNumber(ctx.po.poNumber)) ?? [];
      const adoptId = !ctx.forSubcontractor && vendorId ? pickAdoptablePo(matches as any, vendorId) : null;

      if (adoptId) {
        // Already in QuickBooks: link it, and say so if it differs. Never change QuickBooks.
        await markPoQuickBooksSync(ctx.po.id, { status: "sent", qbPoId: adoptId });
        const differences = comparePoToQuickBooks(
          { lines: ctx.items, qbCustomerId: ctx.project?.qbCustomerId ?? null },
          matches.find((m) => m.Id === adoptId)!,
        );
        if (differences.length) {
          await setPoReview(ctx.po.id, "mismatch", differences.join("; "));
          summary.needYou += 1;
        }
        summary.linked += 1;
        continue;
      }

      const result = await syncPurchaseOrderToQuickBooks(ctx.po.id);
      if (result.status !== "sent" || !result.qbPoId) {
        if (result.status === "failed" || result.status === "skipped") summary.needYou += 1;
        continue;
      }
      summary.sent += 1;
      if (vendorId) {
        try {
          const totalPence = ctx.items.reduce((sum, i) => sum + Math.round(Number(i.totalPrice) * 100), 0);
          if (await looksDuplicated(vendorId, ctx.po.issueDate, totalPence, result.qbPoId)) {
            await setPoReview(ctx.po.id, "possible_duplicate", "QuickBooks has another PO for this supplier with the same total, dated within a week.");
            summary.needYou += 1;
          }
        } catch (error) {
          console.error("QuickBooks duplicate check failed:", describeQuickBooksError(error));
        }
      }
    }
    await setLastCheck(summary);
    return summary;
  } catch (error) {
    if (!(error instanceof QuickBooksNotConnectedError)) console.error("QuickBooks catch-up failed:", describeQuickBooksError(error));
    return null;
  } finally {
    running.delete(companyId);
    refreshAfterQuickBooksChange();
  }
}

/**
 * Called right after an admin connects QuickBooks. The same file as last time: check and send
 * in the background. A different file: do nothing automatically, only warn, because sending
 * dozens of POs into the wrong company's books is the costly mistake.
 */
export async function afterQuickBooksConnected(companyId: number): Promise<void> {
  await runWithCompany(companyId, async () => {
    const tokens = await storage.getQuickBooksTokens();
    if (!tokens) return;
    const { realmId } = await getCompanyQbState();
    if (realmId && realmId !== tokens.realmId) {
      await setLastCheck({ at: new Date().toISOString(), linked: 0, sent: 0, needYou: 0, realmChanged: true });
      return;
    }
    void runQuickBooksCatchUp();
  });
}
