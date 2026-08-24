import { ApprovalStepper } from "civcon-ui";

export function AwaitingContracts() {
  return (
    <div className="w-full max-w-xl">
      <p className="mb-2 text-xs text-muted-foreground">
        REQ-2026-0418 · submitted, awaiting Contracts Manager
      </p>
      <ApprovalStepper status="pending" />
    </div>
  );
}

export function AwaitingFinancialController() {
  return (
    <div className="w-full max-w-xl">
      <p className="mb-2 text-xs text-muted-foreground">
        REQ-2026-0417 · contracts approved, awaiting Financial Controller
      </p>
      <ApprovalStepper status="contracts_approved" />
    </div>
  );
}

export function AwaitingFinancePO() {
  return (
    <div className="w-full max-w-xl">
      <p className="mb-2 text-xs text-muted-foreground">
        REQ-2026-0414 · FC approved, awaiting Finance to raise the PO
      </p>
      <ApprovalStepper status="financial_controller_approved" />
    </div>
  );
}

export function FullyApproved() {
  return (
    <div className="w-full max-w-xl">
      <p className="mb-2 text-xs text-muted-foreground">
        REQ-2026-0411 · approved, PO-2026-0391 raised
      </p>
      <ApprovalStepper status="approved" />
    </div>
  );
}

export function Rejected() {
  return (
    <div className="w-full max-w-xl">
      <p className="mb-2 text-xs text-muted-foreground">
        REQ-2026-0409 · rejected by the Contracts Manager
      </p>
      <ApprovalStepper status="rejected" />
    </div>
  );
}

export function Compact() {
  return (
    <div className="w-full max-w-md space-y-3">
      <div className="flex items-center gap-3">
        <span className="w-40 shrink-0 text-xs text-muted-foreground">REQ-2026-0418</span>
        <ApprovalStepper status="pending" compact />
      </div>
      <div className="flex items-center gap-3">
        <span className="w-40 shrink-0 text-xs text-muted-foreground">REQ-2026-0417</span>
        <ApprovalStepper status="contracts_approved" compact />
      </div>
      <div className="flex items-center gap-3">
        <span className="w-40 shrink-0 text-xs text-muted-foreground">REQ-2026-0411</span>
        <ApprovalStepper status="approved" compact />
      </div>
    </div>
  );
}
