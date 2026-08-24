import { StatusBadge } from "civcon-ui";

export function RequisitionStatuses() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge status="pending" type="requisition" />
      <StatusBadge status="contracts_approved" type="requisition" />
      <StatusBadge status="financial_controller_approved" type="requisition" />
      <StatusBadge status="approved" type="requisition" />
      <StatusBadge status="processing" type="requisition" />
      <StatusBadge status="processed" type="requisition" />
      <StatusBadge status="completed" type="requisition" />
      <StatusBadge status="rejected" type="requisition" />
      <StatusBadge status="cancelled" type="requisition" />
    </div>
  );
}

export function PurchaseOrderStatuses() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge status="draft" type="purchase_order" />
      <StatusBadge status="issued" type="purchase_order" />
      <StatusBadge status="confirmed" type="purchase_order" />
      <StatusBadge status="delivered" type="purchase_order" />
      <StatusBadge status="completed" type="purchase_order" />
      <StatusBadge status="on_hold" type="purchase_order" />
      <StatusBadge status="cancelled" type="purchase_order" />
    </div>
  );
}

export function Variants() {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-20 text-xs text-muted-foreground">compact</span>
        <StatusBadge status="pending" variant="compact" />
        <StatusBadge status="contracts_approved" variant="compact" />
        <StatusBadge status="approved" variant="compact" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-20 text-xs text-muted-foreground">default</span>
        <StatusBadge status="pending" variant="default" />
        <StatusBadge status="contracts_approved" variant="default" />
        <StatusBadge status="approved" variant="default" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-20 text-xs text-muted-foreground">detailed</span>
        <StatusBadge status="pending" variant="detailed" />
        <StatusBadge status="contracts_approved" variant="detailed" />
        <StatusBadge status="approved" variant="detailed" />
      </div>
    </div>
  );
}

export function InRequisitionList() {
  return (
    <div className="w-full max-w-lg divide-y divide-border rounded-lg border">
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">REQ-2026-0418 — C-405 Bridgewater Culvert</p>
          <p className="truncate text-xs text-muted-foreground">Travis Perkins · £4,182.60 net</p>
        </div>
        <StatusBadge status="pending" />
      </div>
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">REQ-2026-0417 — A38 Derby Junction Upgrade</p>
          <p className="truncate text-xs text-muted-foreground">Jewson Civils · £11,940.00 net</p>
        </div>
        <StatusBadge status="contracts_approved" />
      </div>
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">REQ-2026-0411 — Leeds Depot Hardstanding</p>
          <p className="truncate text-xs text-muted-foreground">Aggregate Industries · £27,505.14 net</p>
        </div>
        <StatusBadge status="approved" />
      </div>
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">PO-2026-0388 — Sheffield Ring Road Ducting</p>
          <p className="truncate text-xs text-muted-foreground">Wolseley Infrastructure · £6,320.00 net</p>
        </div>
        <StatusBadge status="issued" type="purchase_order" />
      </div>
    </div>
  );
}
