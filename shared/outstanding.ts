// Outstanding work: the stages a requisition or PO can wait at, who acts on each, and how
// long counts as "waiting too long". Shared by the server (counts, emails, reminders) and
// the client (switcher badges, dashboard panel, sidebar, My work).

export type StageKey = "contracts" | "fc" | "raise_po" | "issue_po" | "qb_sync";

export type StageDef = {
  key: StageKey;
  label: string;
  short: string;
  /** Who can act on items at this stage. */
  permission: string;
  /** Where the items are listed in the app. */
  href: string;
};

export const STAGES: StageDef[] = [
  { key: "contracts", label: "Awaiting contracts approval", short: "Contracts", permission: "requisitions.approve_contracts", href: "/requisitions?status=pending" },
  { key: "fc", label: "Awaiting financial controller approval", short: "FC approval", permission: "requisitions.approve_financial", href: "/awaiting-fc" },
  { key: "raise_po", label: "Approved, waiting for a PO", short: "Raise PO", permission: "requisitions.raise_po", href: "/orders?tab=ready-for-po" },
  { key: "issue_po", label: "Pending PO, waiting to be issued", short: "Issue PO", permission: "purchase_orders.issue", href: "/orders?tab=pending-po" },
  { key: "qb_sync", label: "Issued, not in QuickBooks", short: "QuickBooks", permission: "quickbooks.push", href: "/orders?qb=attention" },
];

export const STAGE_BY_KEY = new Map(STAGES.map((s) => [s.key, s]));

/** Waiting this many days or more: amber ("getting old"). */
export const AMBER_DAYS = 2;
/** Waiting this many days or more: red ("overdue"); approvers are reminded. */
export const RED_DAYS = 5;

export type AgeLevel = "ok" | "amber" | "red";

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysWaiting(since: string | Date | null | undefined, now = Date.now()): number {
  if (!since) return 0;
  const t = typeof since === "string" ? Date.parse(since) : since.getTime();
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now - t) / DAY_MS));
}

export function ageLevel(days: number): AgeLevel {
  if (days >= RED_DAYS) return "red";
  if (days >= AMBER_DAYS) return "amber";
  return "ok";
}

/** "today", "1 day", "6 days". */
export function waitingLabel(days: number): string {
  if (days <= 0) return "today";
  return days === 1 ? "1 day" : `${days} days`;
}

export type OutstandingItem = {
  kind: "requisition" | "purchase_order";
  id: number;
  companyId: number;
  stage: StageKey;
  number: string;
  projectName: string | null;
  requestedByName: string | null;
  totalAmount: string | null;
  /** When it is needed by (YYYY-MM-DD); null once ordered (QuickBooks stage). */
  deliveryDate: string | null;
  /** When it reached this stage (ISO). */
  since: string | null;
};

export type StageSummary = { count: number; oldestSince: string | null };

export type CompanyOutstanding = {
  companyId: number;
  name: string;
  code: string;
  stages: Partial<Record<StageKey, StageSummary>>;
  total: number;
  oldestSince: string | null;
};

export type OutstandingSummary = {
  /** Stages this user can act on (others are never counted for them). */
  stages: StageKey[];
  companies: CompanyOutstanding[];
};

function older(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) <= Date.parse(b) ? a : b;
}

/** Totals per company and stage from a list of items (companies with nothing still listed). */
export function summarise(
  companies: { id: number; name: string; code: string }[],
  stages: StageKey[],
  items: OutstandingItem[],
): OutstandingSummary {
  const byCompany = new Map<number, CompanyOutstanding>(
    companies.map((c) => [c.id, { companyId: c.id, name: c.name, code: c.code, stages: {}, total: 0, oldestSince: null }]),
  );
  for (const item of items) {
    const company = byCompany.get(item.companyId);
    if (!company || !stages.includes(item.stage)) continue;
    const stage = (company.stages[item.stage] ??= { count: 0, oldestSince: null });
    stage.count += 1;
    stage.oldestSince = older(stage.oldestSince, item.since);
    company.total += 1;
    company.oldestSince = older(company.oldestSince, item.since);
  }
  return { stages, companies: Array.from(byCompany.values()) };
}
