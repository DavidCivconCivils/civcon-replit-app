import { WorksTypeBadge } from "civcon-ui";

export function AllWorksTypes() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <WorksTypeBadge worksType="normal_works" />
      <WorksTypeBadge worksType="ce" />
      <WorksTypeBadge worksType={null} />
    </div>
  );
}

export function CompensationEvent() {
  return (
    <div className="flex items-center gap-2">
      <WorksTypeBadge worksType="ce" />
      <span className="text-sm text-muted-foreground">
        Compensation event — charged outside the agreed works scope
      </span>
    </div>
  );
}

export function InRequisitionRows() {
  return (
    <div className="w-full max-w-lg divide-y divide-border rounded-lg border">
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">REQ-2026-0418 — Bridgewater Culvert</p>
          <p className="truncate text-xs text-muted-foreground">Travis Perkins · £4,182.60</p>
        </div>
        <WorksTypeBadge worksType="normal_works" />
      </div>
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">REQ-2026-0419 — Ground remediation, Plot 4</p>
          <p className="truncate text-xs text-muted-foreground">Aggregate Industries · £18,250.00</p>
        </div>
        <WorksTypeBadge worksType="ce" />
      </div>
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">REQ-2026-0402 — Welfare unit hire</p>
          <p className="truncate text-xs text-muted-foreground">Speedy Hire · £960.00</p>
        </div>
        <WorksTypeBadge worksType={undefined} />
      </div>
    </div>
  );
}
