import { z } from "zod";
import { insertSubcontractorSchema } from "@shared/schema";
import { daysUntil, parseDateOnly, toDateOnlyString } from "@/lib/utils";

// Value for a date input: the stored timestamp's local calendar day.
export const toDateInput = (value: Date | string | null | undefined) => {
  const date = parseDateOnly(value);
  return date ? toDateOnlyString(date) : "";
};

// Form schema for subcontractor
export const subcontractorFormSchema = insertSubcontractorSchema.extend({
  publicLiabilityExpiryDate: z.string().min(1, "Public Liability expiry date is required"),
  employerLiabilityExpiryDate: z.string().min(1, "Employer Liability expiry date is required"),
  status: z.enum(["active", "inactive"]).default("active"),
});

export type SubcontractorFormData = z.infer<typeof subcontractorFormSchema>;

// Form schema for certifications
export const certificationFormSchema = z.object({
  certificationName: z.string().min(1, "Certification name is required"),
  certificationId: z.string().min(1, "Certification ID is required"),
  expiryDate: z.string().min(1, "Expiry date is required"),
});

export type CertificationFormData = z.infer<typeof certificationFormSchema>;

// Utility function to get expiry status
export const getExpiryStatus = (expiryDate: string | null) => {
  if (!expiryDate) return { status: "unknown", daysUntilExpiry: 0, variant: "default" as const };
  
  const daysUntilExpiry = daysUntil(expiryDate) ?? 0;

  if (daysUntilExpiry < 0) {
    return { status: "expired", daysUntilExpiry, variant: "destructive" as const };
  } else if (daysUntilExpiry <= 30) {
    return { status: "expiring", daysUntilExpiry, variant: "outline" as const };
  } else {
    return { status: "valid", daysUntilExpiry, variant: "default" as const };
  }
};

export type ExpiryStatus = ReturnType<typeof getExpiryStatus>;
