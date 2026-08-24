import { Badge } from "civcon-ui";

export function Variants() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge>Issued</Badge>
      <Badge variant="secondary">Draft</Badge>
      <Badge variant="destructive">Cancelled</Badge>
      <Badge variant="outline">On hold</Badge>
    </div>
  );
}

export function RequisitionStatuses() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="secondary">Awaiting FC</Badge>
      <Badge variant="outline">Pending PO</Badge>
      <Badge>Approved</Badge>
      <Badge variant="destructive">Rejected</Badge>
      <Badge variant="secondary">Part delivered</Badge>
      <Badge>Delivered</Badge>
    </div>
  );
}

export function InlineWithText() {
  return (
    <div className="max-w-md space-y-3 text-sm">
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono">PO-2041</span>
        <span className="text-muted-foreground">Ravenswood Viaduct</span>
        <Badge>Issued</Badge>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono">PO-2042</span>
        <span className="text-muted-foreground">A38 Culvert Renewal</span>
        <Badge variant="secondary">Awaiting FC</Badge>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono">PO-2043</span>
        <span className="text-muted-foreground">Tyneside Depot Yard</span>
        <Badge variant="destructive">Cancelled</Badge>
      </div>
    </div>
  );
}

export function CountsAndTypes() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="outline">Normal works</Badge>
      <Badge variant="outline">Compensation event</Badge>
      <Badge variant="secondary">Plant hire</Badge>
      <Badge variant="secondary">Materials</Badge>
      <Badge className="tabular-nums">12 open</Badge>
      <Badge variant="destructive" className="tabular-nums">3 overdue</Badge>
    </div>
  );
}
