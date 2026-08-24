import { StatusBadgeWithHelp } from "civcon-ui";

export function RequisitionStatuses() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <StatusBadgeWithHelp status="pending" type="requisition" />
      <StatusBadgeWithHelp status="contracts_approved" type="requisition" />
      <StatusBadgeWithHelp status="financial_controller_approved" type="requisition" />
      <StatusBadgeWithHelp status="approved" type="requisition" />
      <StatusBadgeWithHelp status="rejected" type="requisition" />
      <StatusBadgeWithHelp status="cancelled" type="requisition" />
    </div>
  );
}

export function ApprovalPipeline() {
  return (
    <div className="w-full max-w-md space-y-3">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-muted-foreground">Awaiting Contracts Manager</span>
        <StatusBadgeWithHelp status="pending" type="requisition" />
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-muted-foreground">Awaiting Financial Controller</span>
        <StatusBadgeWithHelp status="contracts_approved" type="requisition" />
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-muted-foreground">Awaiting Finance to raise the PO</span>
        <StatusBadgeWithHelp status="financial_controller_approved" type="requisition" />
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm text-muted-foreground">Approved, PO raised</span>
        <StatusBadgeWithHelp status="approved" type="requisition" />
      </div>
    </div>
  );
}

export function InDetailHeader() {
  return (
    <div className="w-full max-w-md rounded-lg border p-4">
      <p className="text-sm font-semibold">REQ-2026-0417</p>
      <p className="mb-3 text-xs text-muted-foreground">
        A38 Derby Junction Upgrade · raised by the Nottingham depot site manager
      </p>
      <div className="flex items-center gap-6">
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Status</p>
          <StatusBadgeWithHelp status="contracts_approved" type="requisition" />
        </div>
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Net total</p>
          <p className="text-sm font-medium">£11,940.00</p>
        </div>
      </div>
    </div>
  );
}
