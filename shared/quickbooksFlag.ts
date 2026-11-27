// Which issued POs still need to get into QuickBooks. Shared by the server (list data,
// "waiting for you" counts) and the client (badges, row stripes, banner).

/** The date the portal started sending POs to QuickBooks. Older POs are never flagged. */
export const QB_FLAG_FROM = "2026-11-16";

/** Most POs one bulk send takes, so the request finishes in reasonable time. */
export const QB_BULK_LIMIT = 25;

export type QbAttention = "rejected" | "not_sent" | "manual_entry";

export const QB_ATTENTION_LABEL: Record<QbAttention, string> = {
  rejected: "Rejected",
  not_sent: "Not sent",
  manual_entry: "Enter by hand",
};

export interface QbFlagInput {
  status?: string | null;
  qbPoId?: string | null;
  qbSyncStatus?: string | null;
  qbSyncError?: string | null;
  issuedAt?: Date | string | null;
  createdAt?: Date | string | null;
}

/**
 * Why a PO needs attention, or null if it doesn't. A company that has never used
 * QuickBooks has nothing flagged.
 */
export function qbAttention(po: QbFlagInput, companyUsesQuickBooks: boolean): QbAttention | null {
  if (!companyUsesQuickBooks || po.status !== "issued" || po.qbPoId) return null;
  const status = po.qbSyncStatus ?? "not_sent";
  if (status === "sent" || status === "manual") return null;
  const issued = po.issuedAt ?? po.createdAt;
  if (!issued || new Date(issued).getTime() < Date.parse(QB_FLAG_FROM)) return null;
  if (status === "failed") return "rejected";
  // A skip that recorded a reason is one the portal can't send (subcontractor orders).
  return status === "skipped" && po.qbSyncError ? "manual_entry" : "not_sent";
}
