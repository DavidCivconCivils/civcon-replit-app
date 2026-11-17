import { z } from "zod";
import { daysUntil, parseDateOnly } from "@/lib/utils";

export const INSURANCE_TYPES = [
  "Public Liability",
  "Employers Liability",
  "Professional Indemnity",
  "Plant & Equipment",
  "Contractors All Risk",
  "Other",
] as const;

export const complianceFormSchema = z.object({
  name: z.string().min(1, "Name is required").max(255),
  type: z.string().min(1, "Type is required"),
  policyNumber: z.string().max(100).optional().nullable(),
  insurer: z.string().max(255).optional().nullable(),
  startDate: z.string().optional().nullable(),
  expiryDate: z.string().min(1, "Expiry date is required"),
  description: z.string().optional().nullable(),
});

export type ComplianceFormValues = z.infer<typeof complianceFormSchema>;

export interface InsuranceDocument {
  id: number;
  name: string;
  type: string;
  policyNumber: string | null;
  insurer: string | null;
  startDate: string | null;
  expiryDate: string;
  description: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export function getDaysRemaining(expiryDate: string): number {
  return daysUntil(expiryDate) ?? 0;
}

/**
 * IDs of expired documents that a later document of the same type has replaced. They stay on file but are
 * no longer a problem, matching the calendar and the daily email, which both hide them.
 */
export function replacedDocumentIds(documents: InsuranceDocument[]): Set<number> {
  const latest = new Map<string, number>();
  for (const doc of documents) {
    const time = parseDateOnly(doc.expiryDate)?.getTime() ?? -Infinity;
    latest.set(doc.type, Math.max(latest.get(doc.type) ?? -Infinity, time));
  }
  return new Set(
    documents
      .filter(doc => getDaysRemaining(doc.expiryDate) < 0 && (parseDateOnly(doc.expiryDate)?.getTime() ?? -Infinity) < (latest.get(doc.type) ?? -Infinity))
      .map(doc => doc.id),
  );
}

export function formatDate(dateStr: string | null): string {
  const d = parseDateOnly(dateStr);
  return d ? d.toLocaleDateString("en-GB") : "-";
}
