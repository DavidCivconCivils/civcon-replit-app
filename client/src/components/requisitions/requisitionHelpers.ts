import { parseISO } from "date-fns";
import { can, canCancelRequisition, isOpenRequisitionStatus } from "@shared/permissions";

type ActionUser = { id: string; role?: string | null } | null | undefined;

type ActionRequisition = {
  status: string;
  requestedById?: string | null;
  contractsApprovedById?: string | null;
};

export type ApprovalStage = "contracts" | "financial_controller" | "final";

export interface RequisitionActions {
  isOwner: boolean;
  approvalStage: ApprovalStage | null;
  canApprove: boolean;
  canReject: boolean;
  canEdit: boolean;
  canCancel: boolean;
  canEmail: boolean;
  canTagWorksType: boolean;
}

// Mirrors the server rules in shared/permissions plus segregation of duties:
// a non-admin may not approve their own requisition, nor approve the FC stage
// of one they approved at the contracts stage.
export function getRequisitionActions(req: ActionRequisition, user: ActionUser): RequisitionActions {
  const role = user?.role;
  const status = (req.status ?? "").toLowerCase();
  const isOwner = !!user && req.requestedById === user.id;
  const isAdmin = role === "admin";
  const notOwnRequisition = isAdmin || !isOwner;

  let approvalStage: ApprovalStage | null = null;
  if (status === "pending" && can(role, "approveContracts") && notOwnRequisition) {
    approvalStage = "contracts";
  } else if (
    status === "contracts_approved" &&
    can(role, "approveFinancialController") &&
    notOwnRequisition &&
    (isAdmin || req.contractsApprovedById !== user?.id)
  ) {
    approvalStage = "financial_controller";
  } else if (status === "financial_controller_approved" && can(role, "approveFinal") && notOwnRequisition) {
    approvalStage = "final";
  }

  return {
    isOwner,
    approvalStage,
    canApprove: approvalStage !== null,
    canReject: can(role, "rejectRequisition") && isOpenRequisitionStatus(status),
    canEdit: can(role, "editRequisition"),
    canCancel: canCancelRequisition(role, isOwner, status),
    canEmail: isOwner || role === "finance" || role === "admin" || role === "contracts_manager",
    canTagWorksType: can(role, "tagWorksType"),
  };
}

// apiRequest throws `Error("<status>: <body>")`; pull out the server's message.
export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) return fallback;
  const match = error.message.match(/^\d{3}: ([\s\S]*)$/);
  if (!match) return error.message;
  try {
    const body = JSON.parse(match[1]);
    return body?.message || body?.error || fallback;
  } catch {
    return match[1] || fallback;
  }
}

// Parse a date-only 'YYYY-MM-DD' (or ISO timestamp) without the UTC-midnight
// shift that `new Date('YYYY-MM-DD')` causes.
export function parseDateOnly(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const date = parseISO(value);
  return isNaN(date.getTime()) ? null : date;
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
