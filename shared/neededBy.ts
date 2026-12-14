// How urgent an order is, from the date the goods or works are needed (the requisition's
// delivery date). Shared by Ready for PO, My work and the digest email.

/** Needed in this many days or fewer (today included) counts as "due soon". */
export const NEEDED_SOON_DAYS = 2;

export type NeedByLevel = "overdue" | "soon" | "ok";

const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DD" for a date string that starts with a real calendar date, else null. */
export function parseDateOnly(value: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  if (!match) return null;
  const [, y, m, d] = match;
  const t = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return t.getUTCMonth() === Number(m) - 1 && t.getUTCDate() === Number(d) ? `${y}-${m}-${d}` : null;
}

/** Today's date in the UK, "YYYY-MM-DD". */
function ukToday(now: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Calendar days from today (UK) to the needed-by date; negative once it has passed. */
export function daysUntilNeeded(deliveryDate: string | null | undefined, now = Date.now()): number | null {
  const date = parseDateOnly(deliveryDate);
  return date === null ? null : Math.round((Date.parse(date) - Date.parse(ukToday(now))) / DAY_MS);
}

export function needByLevel(days: number): NeedByLevel {
  if (days < 0) return "overdue";
  return days <= NEEDED_SOON_DAYS ? "soon" : "ok";
}

/** Badge text and level, or null when there is no usable date. */
export function needByBadge(deliveryDate: string | null | undefined, now = Date.now()): { level: NeedByLevel; label: string } | null {
  const days = daysUntilNeeded(deliveryDate, now);
  if (days === null) return null;
  const level = needByLevel(days);
  const count = (n: number) => (n === 1 ? "1 day" : `${n} days`);
  if (level === "overdue") return { level, label: `Overdue by ${count(-days)}` };
  if (level === "soon") return { level, label: days === 0 ? "Needed today" : days === 1 ? "Needed tomorrow" : `Needed in ${count(days)}` };
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(Date.parse(parseDateOnly(deliveryDate)!));
  return { level, label: `Needed ${date}` };
}

export type Urgency = { deliveryDate?: string | null; since?: string | null };

// Missing or unreadable values go last.
function ascending(a: number | null, b: number | null): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return a - b;
}

const time = (value: string | null | undefined) => {
  const t = Date.parse(value ?? "");
  return Number.isNaN(t) ? null : t;
};

/** Soonest needed first, then longest waiting. The SQL ORDER BY clauses match this. */
export function compareByNeededBy(a: Urgency, b: Urgency): number {
  return ascending(time(parseDateOnly(a.deliveryDate)), time(parseDateOnly(b.deliveryDate)))
    || ascending(time(a.since), time(b.since));
}
