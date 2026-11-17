import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import type { db as Database } from "./db";
import { employees, jobRoles, certificationTypes, employeeCertifications } from "@shared/schema";
import { currentCompanyId } from "./companyContext";
import { storedCertStatusFor } from "@shared/expiry";
import {
  TRAINING_IMPORT_MAX_ROWS,
  buildCertificationName,
  certificationStatusFor,
  normalizeDate,
  normalizeKey,
  normalizeText,
  splitEmployeeName,
  type TrainingImportRow,
  type TrainingImportRowResult,
  type TrainingImportSummary,
} from "@shared/trainingImport";

// Generous caps to bound the payload; per-column DB limits are checked per row
// in the planner so one bad row doesn't reject the whole file.
const cappedText = z.string().max(1000).default("");

export const trainingImportRequestSchema = z.object({
  rows: z
    .array(
      z.object({
        rowNumber: z.number().int().min(1),
        employeeName: cappedText,
        jobRole: cappedText,
        scheme: cappedText,
        category: cappedText,
        variant: cappedText,
        cardNumber: cappedText,
        issueDate: cappedText,
        expiryDate: cappedText,
        notes: z.string().max(5000).default(""),
      }),
    )
    .min(1, "The file has no rows to import")
    .max(TRAINING_IMPORT_MAX_ROWS, `Import at most ${TRAINING_IMPORT_MAX_ROWS} rows at a time`),
  dryRun: z.boolean().default(true),
  createMissingEmployees: z.boolean().default(true),
  defaultJobRole: z.string().trim().min(1).max(255).default("Operative"),
});

export type TrainingImportRequest = z.infer<typeof trainingImportRequestSchema>;

export type ImportContext = {
  today: string;
  employees: { id: number; firstName: string; lastName: string }[];
  certificationTypes: { id: number; scheme: string | null; category: string | null; variant: string | null }[];
  certifications: {
    id: number;
    employeeId: number;
    certificationTypeId: number;
    certificateNumber: string | null;
    issueDate: string;
    expiryDate: string;
    notes: string | null;
    status?: string | null;
  }[];
};

type EmployeeRef = { id: number } | { newKey: string; firstName: string; lastName: string; jobRole: string };
type CertTypeRef = { id: number } | { newKey: string; scheme: string; category: string; variant: string | null; name: string };

export type PlannedWrite = {
  rowNumber: number;
  employee: EmployeeRef;
  certType: CertTypeRef;
  existingCertificationId: number | null;
  values: {
    certificateNumber: string | null;
    issueDate: string;
    expiryDate: string;
    notes: string | null;
    status?: string;
  };
};

type Candidate = {
  row: TrainingImportRow;
  employee: EmployeeRef;
  certType: CertTypeRef;
  employeeKey: string;
  certTypeKey: string;
  certificationName: string;
  cardNumber: string;
  issueDate: string | null;
  expiryDate: string;
  notes: string;
};

const MANUAL_STATUSES = new Set(["revoked", "suspended"]);

const typeKey = (scheme: string | null, category: string | null, variant: string | null) =>
  `${normalizeKey(scheme)}|${normalizeKey(category)}|${normalizeKey(variant)}`;

function isPreferred(a: Candidate, b: Candidate): boolean {
  if (a.expiryDate !== b.expiryDate) return a.expiryDate > b.expiryDate;
  if (Boolean(a.cardNumber) !== Boolean(b.cardNumber)) return Boolean(a.cardNumber);
  return a.row.rowNumber > b.row.rowNumber;
}

/**
 * Works out what importing `rows` would do against the current training matrix
 * without touching the database. Rows are matched to employees by name and to
 * certification types by scheme + category + variant (case-insensitive).
 */
export function planTrainingImport(
  rows: TrainingImportRow[],
  ctx: ImportContext,
  options: { createMissingEmployees: boolean; defaultJobRole: string },
): { summary: Omit<TrainingImportSummary, "dryRun">; writes: PlannedWrite[] } {
  const results = new Map<number, TrainingImportRowResult>();
  const employeesByName = new Map<string, { id: number }[]>();
  for (const e of ctx.employees) {
    const key = normalizeKey(`${e.firstName} ${e.lastName}`);
    employeesByName.set(key, [...(employeesByName.get(key) ?? []), { id: e.id }]);
  }
  const typesByKey = new Map<string, number>();
  for (const t of ctx.certificationTypes) {
    const key = typeKey(t.scheme, t.category, t.variant);
    if (!typesByKey.has(key)) typesByKey.set(key, t.id);
  }

  const baseResult = (row: TrainingImportRow, name: string): TrainingImportRowResult => ({
    rowNumber: row.rowNumber,
    employeeName: normalizeText(row.employeeName),
    certificationName: name,
    cardNumber: normalizeText(row.cardNumber) || null,
    expiryDate: normalizeDate(row.expiryDate),
    action: "error",
    message: "",
    newEmployee: false,
    newCertificationType: false,
  });

  // New employees/types are shared by every row that mentions them, so the
  // first row in the file decides their spelling and job role.
  const newEmployeeRefs = new Map<string, EmployeeRef>();
  const newCertTypeRefs = new Map<string, CertTypeRef>();

  const candidates: Candidate[] = [];
  for (const row of rows) {
    const scheme = normalizeText(row.scheme) || "Other";
    const category = normalizeText(row.category);
    const variant = normalizeText(row.variant);
    const certificationName = buildCertificationName(scheme, category, variant);
    const result = baseResult(row, certificationName);
    const fail = (message: string) => results.set(row.rowNumber, { ...result, message });

    const displayName = normalizeText(row.employeeName);
    const { firstName, lastName } = splitEmployeeName(displayName);
    const cardNumber = normalizeText(row.cardNumber);
    const expiryDate = normalizeDate(row.expiryDate);
    const issueDate = normalizeDate(row.issueDate);

    if (!displayName) { fail("Employee name is missing"); continue; }
    if (!category) { fail("Category (the card/ticket) is missing"); continue; }
    if (!row.expiryDate.trim()) { fail("Expiry date is missing"); continue; }
    if (!expiryDate) { fail(`Expiry date "${row.expiryDate}" isn't a date (use DD/MM/YYYY)`); continue; }
    if (row.issueDate.trim() && !issueDate) { fail(`Issue date "${row.issueDate}" isn't a date (use DD/MM/YYYY)`); continue; }
    if (issueDate && issueDate > expiryDate) { fail("Issue date is after the expiry date"); continue; }
    if (scheme.length > 100) { fail("Scheme is longer than 100 characters"); continue; }
    if (category.length > 255 || variant.length > 255) { fail("Category or variant is longer than 255 characters"); continue; }
    if (certificationName.length > 500) { fail("Certification name is longer than 500 characters"); continue; }
    if (cardNumber.length > 100) { fail("Card / ID number is longer than 100 characters"); continue; }
    if (firstName.length > 255 || lastName.length > 255) { fail("Employee name is too long"); continue; }

    const employeeKey = normalizeKey(`${firstName} ${lastName}`);
    const matches = employeesByName.get(employeeKey) ?? employeesByName.get(normalizeKey(displayName)) ?? [];
    let employee: EmployeeRef;
    if (matches.length > 1) {
      fail(`${matches.length} employees are called "${displayName}" — add this card manually`);
      continue;
    } else if (matches.length === 1) {
      employee = matches[0];
    } else if (!options.createMissingEmployees) {
      fail(`"${displayName}" isn't in the training matrix — add them first or allow new employees`);
      continue;
    } else if (!lastName) {
      fail(`Can't add new employee "${displayName}" without a surname`);
      continue;
    } else {
      const jobRole = normalizeText(row.jobRole) || options.defaultJobRole;
      if (jobRole.length > 255) { fail("Job role is longer than 255 characters"); continue; }
      employee = newEmployeeRefs.get(employeeKey) ?? { newKey: employeeKey, firstName, lastName, jobRole };
      newEmployeeRefs.set(employeeKey, employee);
    }

    const certTypeKey = typeKey(scheme, category, variant);
    const existingTypeId = typesByKey.get(certTypeKey);
    const certType: CertTypeRef = existingTypeId
      ? { id: existingTypeId }
      : newCertTypeRefs.get(certTypeKey) ?? { newKey: certTypeKey, scheme, category, variant: variant || null, name: certificationName };
    if ("newKey" in certType) newCertTypeRefs.set(certTypeKey, certType);

    candidates.push({
      row,
      employee,
      certType,
      employeeKey: "id" in employee ? `id:${employee.id}` : `new:${employee.newKey}`,
      certTypeKey: "id" in certType ? `id:${certType.id}` : `new:${certType.newKey}`,
      certificationName,
      cardNumber,
      issueDate,
      expiryDate,
      notes: normalizeText(row.notes),
    });
  }

  // The same person + card can appear more than once (e.g. an old and a renewed
  // card). Keep the one that expires last.
  const winners = new Map<string, Candidate>();
  for (const c of candidates) {
    const key = `${c.employeeKey}#${c.certTypeKey}`;
    const current = winners.get(key);
    if (!current || isPreferred(c, current)) winners.set(key, c);
  }

  const writes: PlannedWrite[] = [];
  const newEmployees = new Map<string, string>();
  const newCertificationTypes = new Map<string, string>();

  for (const c of candidates) {
    const result = baseResult(c.row, c.certificationName);
    const winner = winners.get(`${c.employeeKey}#${c.certTypeKey}`)!;
    if (winner !== c) {
      results.set(c.row.rowNumber, {
        ...result,
        action: "skip",
        message: `Duplicate in file — row ${winner.row.rowNumber} is used${winner.expiryDate > c.expiryDate ? " (later expiry)" : ""}`,
      });
      continue;
    }

    const isNewEmployee = !("id" in c.employee);
    const isNewType = !("id" in c.certType);
    result.newEmployee = isNewEmployee;
    result.newCertificationType = isNewType;
    if ("newKey" in c.employee) newEmployees.set(c.employee.newKey, `${c.employee.firstName} ${c.employee.lastName}`);
    if ("newKey" in c.certType) newCertificationTypes.set(c.certType.newKey, c.certType.name);

    const existing =
      "id" in c.employee && "id" in c.certType
        ? ctx.certifications
            .filter((cert) => cert.employeeId === (c.employee as { id: number }).id && cert.certificationTypeId === (c.certType as { id: number }).id)
            .sort((a, b) => (a.expiryDate < b.expiryDate ? 1 : -1))[0]
        : undefined;

    if (!existing) {
      const notes = [c.notes, c.issueDate ? "" : `Issue date not supplied (imported ${ctx.today})`].filter(Boolean).join(" — ");
      writes.push({
        rowNumber: c.row.rowNumber,
        employee: c.employee,
        certType: c.certType,
        existingCertificationId: null,
        values: {
          certificateNumber: c.cardNumber || null,
          issueDate: c.issueDate ?? ctx.today,
          expiryDate: c.expiryDate,
          notes: notes || null,
          status: certificationStatusFor(c.expiryDate, ctx.today),
        },
      });
      const extras = [isNewEmployee && "new employee", isNewType && "new certification type"].filter(Boolean);
      results.set(c.row.rowNumber, {
        ...result,
        action: "create",
        message: `New card${extras.length ? ` (${extras.join(", ")})` : ""}`,
      });
      continue;
    }

    if (c.expiryDate < existing.expiryDate) {
      results.set(c.row.rowNumber, {
        ...result,
        action: "skip",
        message: `A newer card is already on file (expires ${existing.expiryDate})`,
      });
      continue;
    }

    const changes: string[] = [];
    if (c.expiryDate !== existing.expiryDate) changes.push(`expiry ${existing.expiryDate} → ${c.expiryDate}`);
    if (c.cardNumber && c.cardNumber !== (existing.certificateNumber ?? "")) {
      changes.push(existing.certificateNumber ? `card no. ${existing.certificateNumber} → ${c.cardNumber}` : "card no. added");
    }
    if (c.issueDate && c.issueDate !== existing.issueDate) changes.push("issue date");
    if (c.notes && c.notes !== (existing.notes ?? "")) changes.push("notes");

    if (changes.length === 0) {
      results.set(c.row.rowNumber, { ...result, action: "skip", message: "Already up to date" });
      continue;
    }

    writes.push({
      rowNumber: c.row.rowNumber,
      employee: c.employee,
      certType: c.certType,
      existingCertificationId: existing.id,
      values: {
        certificateNumber: c.cardNumber || existing.certificateNumber,
        issueDate: c.issueDate ?? existing.issueDate,
        expiryDate: c.expiryDate,
        notes: c.notes || existing.notes,
        // A revoked or suspended card keeps that status; otherwise it follows the new expiry.
        ...(MANUAL_STATUSES.has(normalizeKey(existing.status)) ? {} : { status: certificationStatusFor(c.expiryDate, ctx.today) }),
      },
    });
    results.set(c.row.rowNumber, { ...result, action: "update", message: `Update: ${changes.join(", ")}` });
  }

  const rowResults = Array.from(results.values()).sort((a, b) => a.rowNumber - b.rowNumber);
  const count = (action: TrainingImportRowResult["action"]) => rowResults.filter((r) => r.action === action).length;
  return {
    summary: {
      total: rowResults.length,
      created: count("create"),
      updated: count("update"),
      skipped: count("skip"),
      errors: count("error"),
      newEmployees: Array.from(newEmployees.values()),
      newCertificationTypes: Array.from(newCertificationTypes.values()),
      rows: rowResults,
    },
    writes,
  };
}

/** Plans the import against live data and, unless `dryRun`, applies it in one transaction. */
export async function runTrainingImport(
  database: typeof Database,
  request: TrainingImportRequest,
  today: string,
): Promise<TrainingImportSummary> {
  // Imports only match and create employees of the active company.
  const companyId = currentCompanyId();
  return database.transaction(async (tx) => {
    const companyEmployeeIds = tx.select({ id: employees.id }).from(employees).where(eq(employees.companyId, companyId));
    const ctx: ImportContext = {
      today,
      employees: await tx.select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName }).from(employees)
        .where(eq(employees.companyId, companyId)),
      certificationTypes: await tx
        .select({ id: certificationTypes.id, scheme: certificationTypes.scheme, category: certificationTypes.category, variant: certificationTypes.variant })
        .from(certificationTypes)
        .orderBy(certificationTypes.id),
      certifications: await tx
        .select({
          id: employeeCertifications.id,
          employeeId: employeeCertifications.employeeId,
          certificationTypeId: employeeCertifications.certificationTypeId,
          certificateNumber: employeeCertifications.certificateNumber,
          issueDate: employeeCertifications.issueDate,
          expiryDate: employeeCertifications.expiryDate,
          notes: employeeCertifications.notes,
          status: employeeCertifications.status,
        })
        .from(employeeCertifications)
        .where(inArray(employeeCertifications.employeeId, companyEmployeeIds)),
    };

    const { summary, writes } = planTrainingImport(request.rows, ctx, request);
    if (request.dryRun || writes.length === 0) return { dryRun: request.dryRun, ...summary };

    const roleIds = new Map<string, number>();
    for (const role of await tx.select().from(jobRoles)) roleIds.set(normalizeKey(role.name), role.id);
    const employeeIds = new Map<string, number>();
    const certTypeIds = new Map<string, number>();

    const resolveEmployee = async (ref: EmployeeRef): Promise<number> => {
      if ("id" in ref) return ref.id;
      const existingId = employeeIds.get(ref.newKey);
      if (existingId) return existingId;
      let jobRoleId = roleIds.get(normalizeKey(ref.jobRole));
      if (!jobRoleId) {
        const [role] = await tx.insert(jobRoles).values({ name: ref.jobRole }).returning();
        jobRoleId = role.id;
        roleIds.set(normalizeKey(ref.jobRole), role.id);
      }
      const [created] = await tx
        .insert(employees)
        .values({ companyId, firstName: ref.firstName, lastName: ref.lastName, jobRoleId, status: "active" })
        .returning({ id: employees.id });
      employeeIds.set(ref.newKey, created.id);
      return created.id;
    };

    const resolveCertType = async (ref: CertTypeRef): Promise<number> => {
      if ("id" in ref) return ref.id;
      const existingId = certTypeIds.get(ref.newKey);
      if (existingId) return existingId;
      const [created] = await tx
        .insert(certificationTypes)
        .values({ scheme: ref.scheme, category: ref.category, variant: ref.variant, name: ref.name, isRequired: false, sortOrder: 0 })
        .returning({ id: certificationTypes.id });
      certTypeIds.set(ref.newKey, created.id);
      return created.id;
    };

    for (const write of writes) {
      if (write.existingCertificationId) {
        // Planning leaves status out for revoked/suspended cards, so it is only normalised when present.
        const values = write.values.status === undefined
          ? write.values
          : { ...write.values, status: storedCertStatusFor(write.values.expiryDate, write.values.status, today) };
        await tx
          .update(employeeCertifications)
          .set({ ...values, updatedAt: new Date() })
          .where(and(eq(employeeCertifications.id, write.existingCertificationId), inArray(employeeCertifications.employeeId, companyEmployeeIds)));
      } else {
        await tx.insert(employeeCertifications).values({
          employeeId: await resolveEmployee(write.employee),
          certificationTypeId: await resolveCertType(write.certType),
          ...write.values,
          status: storedCertStatusFor(write.values.expiryDate, write.values.status ?? null, today),
        });
      }
    }

    return { dryRun: false, ...summary };
  });
}
