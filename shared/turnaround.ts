// How long each step from raising a requisition to raising its PO takes.

export const TURNAROUND_PERIODS = ["30", "90", "365", "all"] as const;
export type TurnaroundPeriod = (typeof TURNAROUND_PERIODS)[number];

export const TURNAROUND_STAGES = ["leadDays", "cmHours", "fcHours", "poHours"] as const;
export type TurnaroundStage = (typeof TURNAROUND_STAGES)[number];

/** One requisition. A stage is null until both of its ends have happened. */
export type TurnaroundRow = {
  companyName: string;
  requesterId: string | null;
  requesterName: string;
} & Record<TurnaroundStage, number | null>;

export type StageStats = { count: number; avg: number | null; median: number | null };
export type TurnaroundGroup = {
  key: string;
  name: string;
  total: number;
  stages: Record<TurnaroundStage, StageStats>;
};
export type TurnaroundSummary = {
  overall: TurnaroundGroup;
  companies: TurnaroundGroup[];
  requesters: TurnaroundGroup[];
};

function stats(values: number[]): StageStats {
  const count = values.length;
  if (!count) return { count, avg: null, median: null };
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(count / 2);
  return {
    count,
    avg: sorted.reduce((sum, v) => sum + v, 0) / count,
    median: count % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
  };
}

function group(key: string, name: string, rows: TurnaroundRow[]): TurnaroundGroup {
  const stages = Object.fromEntries(
    TURNAROUND_STAGES.map((stage) => [
      stage,
      stats(rows.map((r) => r[stage]).filter((v): v is number => v !== null)),
    ]),
  ) as Record<TurnaroundStage, StageStats>;
  return { key, name, total: rows.length, stages };
}

function groupBy(rows: TurnaroundRow[], id: (r: TurnaroundRow) => string, name: (r: TurnaroundRow) => string) {
  const buckets = new Map<string, TurnaroundRow[]>();
  for (const row of rows) {
    const bucket = buckets.get(id(row));
    if (bucket) bucket.push(row);
    else buckets.set(id(row), [row]);
  }
  return Array.from(buckets, ([key, list]) => group(key, name(list[0]), list));
}

export function summariseTurnaround(rows: TurnaroundRow[]): TurnaroundSummary {
  return {
    overall: group("all", "All companies", rows),
    companies: groupBy(rows, (r) => r.companyName, (r) => r.companyName)
      .sort((a, b) => a.name.localeCompare(b.name)),
    // Shortest notice first, so last-minute ordering stands out.
    requesters: groupBy(rows, (r) => r.requesterId ?? r.requesterName, (r) => r.requesterName)
      .sort((a, b) => (a.stages.leadDays.median ?? Infinity) - (b.stages.leadDays.median ?? Infinity)),
  };
}
