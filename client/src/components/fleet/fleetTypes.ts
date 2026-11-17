import { z } from "zod";
import { expiryStatus } from "@shared/expiry";

export const vehicleFormSchema = z.object({
  registration: z.string().min(1, "Registration is required").max(20),
  make: z.string().min(1, "Make is required").max(100),
  model: z.string().min(1, "Model is required").max(100),
  driver: z.string().max(255).optional().nullable(),
  driverUserId: z.string().optional().nullable(),
  motDate: z.string().optional().nullable(),
  taxDate: z.string().optional().nullable(),
  serviceDate: z.string().optional().nullable(),
  insuranceDate: z.string().optional().nullable(),
  hasChapter8: z.boolean().default(false),
  hasBeacons: z.boolean().default(false),
  status: z.string().default("active"),
  notes: z.string().optional().nullable(),
});

export type VehicleFormValues = z.infer<typeof vehicleFormSchema>;

export type SortField = "registration" | "make" | "motDate" | null;
export type SortDirection = "asc" | "desc";

// Types for MOT data from DVSA API
export interface MotTest {
  completedDate: string | null;
  expiryDate: string | null;
  testResult: string;
  odometerValue: number | string | null; // API may return string or number
  odometerUnit: string;
  motTestNumber: string;
  rfrAndComments: Array<{
    type: string;
    text: string;
    dangerous?: boolean;
  }>;
}

export interface VehicleMotData {
  registration: string;
  make: string;
  model: string;
  colour: string;
  fuelType: string;
  engineSize: string | number; // API may return string or number
  motExpiry: string | null;
  latestMileage: number | null;
  motTests: MotTest[];
}

// Shared by the stats cards and the list so both agree on "due today".
export function getDateStatus(dateStr: string | null): "expired" | "expiring-soon" | "ok" {
  const status = expiryStatus(dateStr);
  if (status === "expired") return "expired";
  if (status === "due_soon") return "expiring-soon";
  return "ok";
}
