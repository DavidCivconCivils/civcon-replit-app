// Data access for the QuickBooks catch-up check: which POs to look at, the review flags,
// and the company's last-connected file and last check result.
import { companies, purchaseOrders } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, and, inArray, isNull } from "drizzle-orm";
import { currentCompanyId as cid } from "../companyContext";
import { QB_FLAG_FROM, type QbCheckSummary } from "@shared/quickbooksFlag";

export type QbReview = "mismatch" | "possible_duplicate";

/** Issued POs since the QuickBooks go-live that aren't linked to a QuickBooks PO yet. */
export async function listUnsentPoIds(): Promise<number[]> {
  const rows = await db
    .select({ id: purchaseOrders.id, issuedAt: purchaseOrders.issuedAt, createdAt: purchaseOrders.createdAt })
    .from(purchaseOrders)
    .where(and(
      eq(purchaseOrders.companyId, cid()),
      eq(purchaseOrders.status, "issued"),
      isNull(purchaseOrders.qbPoId),
      inArray(purchaseOrders.qbSyncStatus, ["not_sent", "failed", "skipped"]),
    ))
    .orderBy(purchaseOrders.id);
  const from = Date.parse(QB_FLAG_FROM);
  return rows
    .filter((r) => {
      const at = r.issuedAt ?? r.createdAt;
      return !!at && new Date(at).getTime() >= from;
    })
    .map((r) => r.id);
}

export async function setPoReview(poId: number, review: QbReview | null, note: string | null = null): Promise<void> {
  await db.update(purchaseOrders)
    .set({ qbReview: review, qbReviewNote: review ? note : null })
    .where(and(eq(purchaseOrders.id, poId), eq(purchaseOrders.companyId, cid())));
}

export async function getCompanyQbState(): Promise<{ realmId: string | null; lastCheck: QbCheckSummary | null }> {
  const [row] = await db.select({ realmId: companies.qbRealmId, lastCheck: companies.qbLastCheck })
    .from(companies).where(eq(companies.id, cid()));
  return { realmId: row?.realmId ?? null, lastCheck: (row?.lastCheck as QbCheckSummary | null) ?? null };
}

export async function setCompanyQbRealm(realmId: string): Promise<void> {
  await db.update(companies).set({ qbRealmId: realmId }).where(eq(companies.id, cid()));
}

export async function setLastCheck(summary: QbCheckSummary): Promise<void> {
  await db.update(companies).set({ qbLastCheck: summary }).where(eq(companies.id, cid()));
}
