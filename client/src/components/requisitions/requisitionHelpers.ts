import { canCancelRequisition, isOpenRequisitionStatus } from "@shared/permissions";

type ActionUser = { id: string; role?: string | null } | null | undefined;
// usePermissions().can — the signed-in user's permission check.
type Can = (key: string) => boolean;

type ActionRequisition = {
  status: string;
  requestedById?: string | null;
  contractsApprovedById?: string | null;
  financialControllerApprovedById?: string | null;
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

// Mirrors the server rules (role permissions plus segregation of duties): a
// non-admin may not approve their own requisition, nor approve two stages of
// the same one. The final stage is Finance raising the PO.
export function getRequisitionActions(req: ActionRequisition, user: ActionUser, can: Can): RequisitionActions {
  const role = user?.role;
  const status = (req.status ?? "").toLowerCase();
  const isOwner = !!user && req.requestedById === user.id;
  const isAdmin = role === "admin";
  const notOwnRequisition = isAdmin || !isOwner;

  let approvalStage: ApprovalStage | null = null;
  if (status === "pending" && can("requisitions.approve_contracts") && notOwnRequisition) {
    approvalStage = "contracts";
  } else if (
    status === "contracts_approved" &&
    can("requisitions.approve_financial") &&
    notOwnRequisition &&
    (isAdmin || req.contractsApprovedById !== user?.id)
  ) {
    approvalStage = "financial_controller";
  } else if (
    status === "financial_controller_approved" &&
    can("requisitions.raise_po") &&
    notOwnRequisition &&
    (isAdmin || req.financialControllerApprovedById !== user?.id)
  ) {
    approvalStage = "final";
  }

  return {
    isOwner,
    approvalStage,
    canApprove: approvalStage !== null,
    canReject: (can("requisitions.approve_contracts") || can("requisitions.approve_financial") || can("requisitions.raise_po")) && isOpenRequisitionStatus(status),
    canEdit: can("requisitions.edit"),
    canCancel: canCancelRequisition(role, isOwner, status),
    canEmail: isOwner || can("requisitions.view_all"),
    canTagWorksType: can("requisitions.tag_works_type"),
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
