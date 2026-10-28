// Scoping helpers, error types and small utilities shared by the storage classes.
import { projects, suppliers, requisitions, purchaseOrders, emailLogs, subcontractors, errorLogs, employees, userCompanies } from "@shared/schema";
import { txDb as db } from "../dbTransaction";
import { eq, or, sql } from "drizzle-orm";
import { currentCompanyId as cid } from "../companyContext";
import { getCompany } from "../companies";

// Ids of the active company's parent records. Child tables (depots, items, addresses,
// certifications…) carry no company_id of their own, so they are scoped through these.
export const companyProjectIds = () => db.select({ id: projects.id }).from(projects).where(eq(projects.companyId, cid()));
export const companySupplierIds = () => db.select({ id: suppliers.id }).from(suppliers).where(eq(suppliers.companyId, cid()));
export const companyRequisitionIds = () => db.select({ id: requisitions.id }).from(requisitions).where(eq(requisitions.companyId, cid()));
export const companySubcontractorIds = () => db.select({ id: subcontractors.id }).from(subcontractors).where(eq(subcontractors.companyId, cid()));
export const companyEmployeeIds = () => db.select({ id: employees.id }).from(employees).where(eq(employees.companyId, cid()));
export const companyEmailLogIds = () => db.select({ id: emailLogs.id }).from(emailLogs).where(eq(emailLogs.companyId, cid()));
export const companyUserIds = () => db.select({ id: userCompanies.userId }).from(userCompanies).where(eq(userCompanies.companyId, cid()));

export class NotInCompanyError extends Error {
  constructor(entity: string, id: number) {
    super(`${entity} with ID ${id} does not exist`);
    this.name = "NotInCompanyError";
  }
}

// A date or timestamp as its UK calendar date, YYYY-MM-DD (sorts as a string).
export function ukDate(value: Date | string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}

// Spend figures count only POs actually issued to suppliers.
export const issuedPo = () => eq(purchaseOrders.status, 'issued');

// Error logs an admin of the active company may see: their company's, plus ones
// raised outside any company (e.g. before sign-in).
export const companyErrorLogs = () => or(eq(errorLogs.companyId, cid()), sql`${errorLogs.companyId} IS NULL`);

// ILIKE pattern matching `text` literally anywhere (escapes % _ and \).
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
}

// Monday 00:00 of the current week in UK time, for weekly limits.
export const ukWeekStart = sql`(date_trunc('week', now() AT TIME ZONE 'Europe/London') AT TIME ZONE 'Europe/London')`;

// A record can't be deleted because other records still refer to it.
export class InUseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InUseError";
  }
}

export class EmergencyLimitError extends Error {
  constructor(public limit: number) {
    super(`Weekly emergency PO limit of ${limit} reached`);
    this.name = "EmergencyLimitError";
  }
}

// Prefix for REQ/PO numbers of the active company ("" for the original company).
export async function numberPrefix(): Promise<string> {
  const company = await getCompany(cid());
  return company?.numberPrefix ?? "";
}
