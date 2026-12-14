// How long each step from raising a requisition to raising its PO takes.

export const TURNAROUND_PERIODS = ["30", "90", "365", "all"] as const;
export type TurnaroundPeriod = (typeof TURNAROUND_PERIODS)[number];

export const TURNAROUND_STAGES = ["leadDays", "cmHours", "fcHours", "poHours"] as const;
export type TurnaroundStage = (typeof TURNAROUND_STAGES)[number];

export type Person = { id: string | null; name: string };

/** One requisition. A stage is null until both of its ends have happened. */
export type TurnaroundRow = {
  companyName: string;
  requester: Person;
  /** Who did each step; null if it hasn't happened or nobody was recorded. */
  contractsManager: Person | null;
  financialController: Person | null;
  poRaiser: Person | null;
} & Record<TurnaroundStage, number | null>;

export type StageStats = { count: number; avg: number | null; median: number | null };
export type TurnaroundGroup = {
  key: string;
  name: string;
  total: number;
  stages: Record<TurnaroundStage, StageStats>;
};
/** One person's times for the step they carry out. */
export type PersonStats = { key: string; name: string } & StageStats;
export type TurnaroundSummary = {
  overall: TurnaroundGroup;
  companies: TurnaroundGroup[];
  team: Record<TurnaroundStage, PersonStats[]>;
};

// Which person on a requisition each stage is credited to.
const STAGE_ACTOR: Record<TurnaroundStage, (r: TurnaroundRow) => Person | null> = {
  leadDays: (r) => r.requester,
  cmHours: (r) => r.contractsManager,
  fcHours: (r) => r.financialController,
  poHours: (r) => r.poRaiser,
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

function byPerson(rows: TurnaroundRow[], stage: TurnaroundStage): PersonStats[] {
  const buckets = new Map<string, { name: string; values: number[] }>();
  for (const row of rows) {
    const value = row[stage];
    if (value === null) continue;
    const person = STAGE_ACTOR[stage](row) ?? { id: null, name: "Unknown" };
    const key = person.id ?? person.name;
    const bucket = buckets.get(key);
    if (bucket) bucket.values.push(value);
    else buckets.set(key, { name: person.name, values: [value] });
  }
  // Worst first: the shortest notice, or the longest wait.
  const direction = stage === "leadDays" ? 1 : -1;
  return Array.from(buckets, ([key, b]) => ({ key, name: b.name, ...stats(b.values) }))
    .sort((a, b) => direction * ((a.median ?? 0) - (b.median ?? 0)));
}

export function summariseTurnaround(rows: TurnaroundRow[]): TurnaroundSummary {
  return {
    overall: group("all", "All companies", rows),
    companies: groupBy(rows, (r) => r.companyName, (r) => r.companyName)
      .sort((a, b) => a.name.localeCompare(b.name)),
    team: Object.fromEntries(
      TURNAROUND_STAGES.map((stage) => [stage, byPerson(rows, stage)]),
    ) as Record<TurnaroundStage, PersonStats[]>,
  };
}
