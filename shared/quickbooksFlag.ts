// Which issued POs still need to get into QuickBooks. Shared by the server (list data,
// "waiting for you" counts) and the client (badges, row stripes, banner).

/** The date the portal started sending POs to QuickBooks. Older POs are never flagged. */
export const QB_FLAG_FROM = "2026-11-16";

/** Most POs one bulk send takes, so the request finishes in reasonable time. */
export const QB_BULK_LIMIT = 25;

export type QbAttention =
  | "rejected" | "not_sent" | "manual_entry"
  | "waiting_connection" | "mismatch" | "possible_duplicate";

export const QB_ATTENTION_LABEL: Record<QbAttention, string> = {
  rejected: "Rejected",
  not_sent: "Not sent",
  manual_entry: "Enter by hand",
  waiting_connection: "Waiting for QuickBooks connection",
  mismatch: "Doesn't match QuickBooks",
  possible_duplicate: "Possible duplicate",
};

/** What the last "check QuickBooks" run found; stored on the company. */
export interface QbCheckSummary {
  at: string;
  /** Already in QuickBooks (entered by hand), now linked */
  linked: number;
  /** Sent by the portal during the check */
  sent: number;
  /** Still need a person: rejected, can't be sent, mismatch or possible duplicate */
  needYou: number;
  /** Reconnected to a different QuickBooks file, so nothing was checked or sent */
  realmChanged?: boolean;
}

/**
 * Intuit puts the actual reason after a generic sentence, which pushes it out of sight.
 * Drop the boilerplate so the reason comes first; keep it if there is nothing after it.
 */
export function readableQbError(error: string): string {
  return error
    .replace(/(?:\b\d+: )?A business validation error has occurred while processing your request: (?=\S)/gi, "")
    .replace(/Business Validation Error: (?=\S)/gi, "");
}

export interface QbFlagInput {
  status?: string | null;
  qbPoId?: string | null;
  qbSyncStatus?: string | null;
  qbSyncError?: string | null;
  qbReview?: string | null;
  issuedAt?: Date | string | null;
  createdAt?: Date | string | null;
}

/**
 * Why a PO needs attention, or null if it doesn't. `connected` is whether the company's
 * QuickBooks is connected right now: while it isn't, unsent POs wait for the connection.
 */
export function qbAttention(po: QbFlagInput, connected: boolean): QbAttention | null {
  if (po.status !== "issued") return null;
  const issued = po.issuedAt ?? po.createdAt;
  if (!issued || new Date(issued).getTime() < Date.parse(QB_FLAG_FROM)) return null;
  // Found in QuickBooks by a check, but needs a look (even though it is linked).
  if (po.qbReview === "mismatch") return "mismatch";
  if (po.qbReview === "possible_duplicate") return "possible_duplicate";
  if (po.qbPoId) return null;
  const status = po.qbSyncStatus ?? "not_sent";
  if (status === "sent" || status === "manual") return null;
  if (!connected) return "waiting_connection";
  if (status === "failed") return "rejected";
  // A skip that recorded a reason is one the portal can't send (subcontractor orders).
  return status === "skipped" && po.qbSyncError ? "manual_entry" : "not_sent";
}
