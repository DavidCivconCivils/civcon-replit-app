import { PerformanceBadge } from "civcon-ui";

const onTime = {
  performanceStatus: "on-time" as const,
  daysBeforeDelivery: 9,
  performanceColor: "green" as const,
  performanceLabel: "On time",
};

const lastMinute = {
  performanceStatus: "last-minute" as const,
  daysBeforeDelivery: 1,
  performanceColor: "red" as const,
  performanceLabel: "Last minute order",
};

export function Statuses() {
  return (
    <div className="flex items-center gap-6">
      <div className="flex items-center gap-2">
        <PerformanceBadge performance={onTime} />
        <span className="text-sm text-muted-foreground">On time (9 days lead)</span>
      </div>
      <div className="flex items-center gap-2">
        <PerformanceBadge performance={lastMinute} />
        <span className="text-sm text-muted-foreground">Last minute (1 day lead)</span>
      </div>
    </div>
  );
}

export function InOrderList() {
  return (
    <div className="w-full max-w-lg divide-y divide-border rounded-lg border">
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">PO-2026-0388 — Sheffield Ring Road Ducting</p>
          <p className="truncate text-xs text-muted-foreground">
            Wolseley Infrastructure · delivery 14 Sep 2026
          </p>
        </div>
        <PerformanceBadge performance={onTime} />
      </div>
      <div className="flex items-center justify-between gap-4 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">PO-2026-0391 — Leeds Depot Hardstanding</p>
          <p className="truncate text-xs text-muted-foreground">
            Aggregate Industries · delivery 26 Aug 2026
          </p>
        </div>
        <PerformanceBadge performance={lastMinute} />
      </div>
    </div>
  );
}

export function TeamPerformanceGrid() {
  return (
    <div className="grid w-full max-w-lg grid-cols-2 gap-3">
      <div className="flex items-center gap-3 rounded-lg border p-3">
        <PerformanceBadge performance={onTime} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">Nottingham depot</p>
          <p className="truncate text-xs text-muted-foreground">18 of 20 orders on time</p>
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-lg border p-3">
        <PerformanceBadge performance={lastMinute} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">Leeds depot</p>
          <p className="truncate text-xs text-muted-foreground">7 of 15 orders last minute</p>
        </div>
      </div>
    </div>
  );
}
