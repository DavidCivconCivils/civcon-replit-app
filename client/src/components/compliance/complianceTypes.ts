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

export function formatDate(dateStr: string | null): string {
  const d = parseDateOnly(dateStr);
  return d ? d.toLocaleDateString("en-GB") : "-";
}
