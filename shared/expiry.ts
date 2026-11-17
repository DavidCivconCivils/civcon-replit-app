// Single definition of "expired" / "due soon" used by the client and the server.
// Dates are compared as UK calendar days so results don't shift around midnight/BST.

export const EXPIRING_SOON_DAYS = 30;

/** Days from `today` (YYYY-MM-DD) until `date` (YYYY-MM-DD); negative once expired. */
export function daysBetween(today: string, date: string): number {
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${date}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

/** Today's date (YYYY-MM-DD) in the UK, so expiry checks don't shift by a day around midnight in BST. */
export function londonToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const ukToday = londonToday;

export type ExpiryStatus = "expired" | "due_soon" | "ok" | "none";

/** Days until a date (UK calendar days), or null when there is no usable date. */
export function daysUntilExpiry(date: string | Date | null | undefined, today: string = londonToday()): number | null {
  if (!date) return null;
  const text = date instanceof Date ? date.toISOString() : String(date);
  const day = text.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return daysBetween(today, day);
}

/** expired before today, due_soon within `soonDays` (default 30), none when there is no date. */
export function expiryStatus(
  date: string | Date | null | undefined,
  opts: { soonDays?: number; today?: string } = {},
): ExpiryStatus {
  const days = daysUntilExpiry(date, opts.today);
  if (days === null) return "none";
  if (days < 0) return "expired";
  if (days <= (opts.soonDays ?? EXPIRING_SOON_DAYS)) return "due_soon";
  return "ok";
}

/** Status values stored on certificates. revoked/suspended/pending are set by people, the rest are computed. */
export type StoredCertStatus = "valid" | "expiring" | "expired" | "revoked" | "suspended" | "pending";

const MANUAL_STATUSES = new Set(["revoked", "suspended", "pending"]);

/** Normalises any historic spelling ("Valid", "Expiring Soon", ...) to the stored vocabulary. */
export function normaliseCertStatus(status: string | null | undefined): StoredCertStatus | "" {
  const s = (status ?? "").trim().toLowerCase();
  if (!s) return "";
  if (s === "expiring soon" || s === "expiring") return "expiring";
  if (s === "valid" || s === "expired" || MANUAL_STATUSES.has(s)) return s as StoredCertStatus;
  return "";
}

/** Status to store for a certificate: revoked/suspended/pending are kept, everything else follows the expiry date. */
export function storedCertStatusFor(
  expiryDate: string | Date | null | undefined,
  current: string | null | undefined,
  today: string = londonToday(),
): StoredCertStatus {
  const kept = normaliseCertStatus(current);
  if (kept === "revoked" || kept === "suspended" || kept === "pending") return kept;
  const status = expiryStatus(expiryDate, { today });
  if (status === "expired") return "expired";
  if (status === "due_soon") return "expiring";
  return "valid";
}

export interface RequiredTypeLike { id: number; isRequired: boolean }
export interface CertLike { certificationTypeId: number }

/** Required certification types an employee holds no certificate for at all. */
export function missingRequiredTypes<T extends RequiredTypeLike>(certs: CertLike[], types: T[]): T[] {
  const held = new Set(certs.map((c) => c.certificationTypeId));
  return types.filter((t) => t.isRequired && !held.has(t.id));
}
