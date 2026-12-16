// How long each step from raising a requisition to raising its PO takes.

export const TURNAROUND_PERIODS = ["30", "90", "365", "all"] as const;
export type TurnaroundPeriod = (typeof TURNAROUND_PERIODS)[number];

export const TURNAROUND_STAGES = ["leadDays", "cmHours", "fcHours", "poHours"] as const;
export type TurnaroundStage = (typeof TURNAROUND_STAGES)[number];

export type Person = { id: string | null; name: string };

/** One requisition. A stage is null until both of its ends have happened. */
export type TurnaroundRow = {
  requester: Person;
  /** Who did each step; null if it hasn't happened or nobody was recorded. */
  contractsManager: Person | null;
  financialController: Person | null;
  poRaiser: Person | null;
} & Record<TurnaroundStage, number | null>;

export type StageStats = { count: number; avg: number | null; median: number | null };
/** One person's times for the step they carry out. */
export type PersonStats = { key: string; name: string } & StageStats;
export type TurnaroundSummary = {
  total: number;
  team: Record<TurnaroundStage, PersonStats[]>;
};

export type Rating = { tone: "good" | "ok" | "slow"; word: string; fill: number };

/**
 * How a person's usual time is judged. Ordering: days of notice, more is better.
 * Other steps: hours waited, under half a day is quick and over a day is slow.
 */
export function rateStage(stage: TurnaroundStage, value: number): Rating {
  const fill = (percent: number) => Math.round(Math.min(100, Math.max(8, percent)));
  if (stage === "leadDays") {
    const [tone, word] = value >= 5 ? ["good", "Great planning"] as const
      : value >= 2 ? ["ok", "Cutting it fine"] as const
      : ["slow", "Last minute"] as const;
    return { tone, word, fill: fill(value * 10) };
  }
  const [tone, word] = value < 12 ? ["good", "Quick"] as const
    : value <= 24 ? ["ok", "OK"] as const
    : ["slow", "Slow"] as const;
  return { tone, word, fill: fill(100 - (value / 48) * 100) };
}

// Which person on a requisition each stage is credited to.
const STAGE_ACTOR: Record<TurnaroundStage, (r: TurnaroundRow) => Person | null> = {
  leadDays: (r) => r.requester,
  cmHours: (r) => r.contractsManager,
  fcHours: (r) => r.financialController,
  poHours: (r) => r.poRaiser,
};

/** A wait in words, e.g. "40 minutes", "3 hours", "2.5 days". */
export function formatWait(hours: number): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (hours < 1) return plural(Math.max(1, Math.round(hours * 60)), "minute");
  if (hours < 24) return plural(Math.round(hours), "hour");
  return plural(Math.round((hours / 24) * 10) / 10, "day");
}

type Stamp = Date | string | null | undefined;

export type TimelineRequisition = {
  createdAt?: Stamp;
  requestedByName?: string | null;
  contractsApprovedAt?: Stamp;
  contractsApprovedByName?: string | null;
  financialControllerApprovedAt?: Stamp;
  financialControllerApprovedByName?: string | null;
};

export type TimelinePurchaseOrder = {
  status?: string | null;
  createdAt?: Stamp;
  issuedAt?: Stamp;
  issuedByName?: string | null;
};

export type TimelineStep = {
  /** The turnaround stage this step is rated as; submitting the requisition has no wait. */
  stage: "cmHours" | "fcHours" | "poHours" | null;
  label: string;
  who: string | null;
  at: Date | null;
  /** Hours since the step before; null unless both happened, in order. */
  tookHours: number | null;
};

/** The requester stood in for the Contracts Manager: approved at the very instant of submitting. */
export function contractsStepSkipped(submitted: Stamp, approved: Stamp): boolean {
  return !!submitted && !!approved && new Date(submitted).getTime() === new Date(approved).getTime();
}

/** The steps one order went through, from submitting the requisition to raising its PO. */
export function requisitionTimeline(requisition: TimelineRequisition, po: TimelinePurchaseOrder): TimelineStep[] {
  const date = (value: Stamp) => (value ? new Date(value) : null);
  const step = (stage: TimelineStep["stage"], label: string, who: string | null | undefined, at: Date | null, previous: Date | null): TimelineStep => {
    const hours = at && previous ? (at.getTime() - previous.getTime()) / 3_600_000 : null;
    // A negative gap means the record was back-dated or corrected, so it isn't a real wait.
    return { stage, label, who: who || null, at, tookHours: hours === null || hours < 0 ? null : hours };
  };

  const submitted = date(requisition.createdAt);
  const cmApproved = date(requisition.contractsApprovedAt);
  const fcApproved = date(requisition.financialControllerApprovedAt);
  // As in the Settings turnaround: a pending or cancelled PO hasn't been raised.
  const raised = ["pending", "cancelled"].includes(po.status?.toLowerCase() ?? "")
    ? null : date(po.issuedAt ?? po.createdAt);

  return [
    step(null, "Requisition submitted", requisition.requestedByName, submitted, null),
    contractsStepSkipped(requisition.createdAt, requisition.contractsApprovedAt)
      // No wait to time or rate: nobody was asked.
      ? step(null, "Contracts approval skipped (auto-approved)", requisition.contractsApprovedByName, cmApproved, null)
      : step("cmHours", "Contracts Manager approved", requisition.contractsApprovedByName, cmApproved, submitted),
    step("fcHours", "Financial Controller approved", requisition.financialControllerApprovedByName, fcApproved, cmApproved),
    step("poHours", "Finance Team raised PO", raised ? po.issuedByName : null, raised, fcApproved),
  ];
}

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
    total: rows.length,
    team: Object.fromEntries(
      TURNAROUND_STAGES.map((stage) => [stage, byPerson(rows, stage)]),
    ) as Record<TurnaroundStage, PersonStats[]>,
  };
}
