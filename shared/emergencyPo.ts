// Emergency breakdown PO rules shared by the server and client, free of database
// imports so they can be unit-tested.
import { z } from "zod";
import { isDeveloper } from "./permissions";

/** The most one emergency PO may be for, in pounds. */
export const EMERGENCY_PO_MAX_VALUE = 25000;

/** Emergency POs a user may raise per week unless an administrator sets their own limit. */
export const DEFAULT_EMERGENCY_LIMIT = 10;

const UNLIMITED = Number.MAX_SAFE_INTEGER;

/** Developers have no weekly emergency allowance. */
export const weeklyLimitFor = (user: { role?: string | null; emergencyLimit?: number | null } | null | undefined): number =>
  isDeveloper(user?.role) ? UNLIMITED : user?.emergencyLimit ?? DEFAULT_EMERGENCY_LIMIT;

export const isUnlimitedEmergencyLimit = (limit: number): boolean => limit >= UNLIMITED;

export const formatEmergencyLimit = (limit: number): string =>
  isUnlimitedEmergencyLimit(limit) ? "Unlimited" : String(limit);

export const emergencyPoRequestSchema = z.object({
  projectId: z.coerce.number().int().positive(),
  supplierId: z.coerce.number().int().positive(),
  supplierDepotId: z.coerce.number().int().positive().nullable().optional(),
  plantAsset: z.string().trim().min(1, "Plant/asset is required").max(255),
  breakdownDescription: z.string().trim().min(1, "Breakdown description is required").max(5000),
  estimatedCost: z.string().or(z.number()).transform(v => String(v).trim())
    .refine(v => /^\d+(\.\d{1,2})?$/.test(v), "Estimated cost must be a number with at most 2 decimal places")
    .refine(v => Number(v) > 0, "Estimated cost must be a positive number")
    .refine(v => Number(v) <= EMERGENCY_PO_MAX_VALUE, `Estimated cost cannot exceed £${EMERGENCY_PO_MAX_VALUE.toLocaleString("en-GB")} for an emergency PO. Please contact HQ for authorisation.`),
  confirmationChecked: z.literal(true, { errorMap: () => ({ message: "You must confirm the breakdown statement" }) }),
});

/** Other people's emergency POs are only for holders of emergency.view_all. */
export const canSeeEmergencyPo = (epo: { createdById: string | null }, userId: string, canViewAll: boolean): boolean =>
  canViewAll || epo.createdById === userId;

export const visibleEmergencyPos = <T extends { createdById: string | null }>(epos: T[], userId: string, canViewAll: boolean): T[] =>
  epos.filter(epo => canSeeEmergencyPo(epo, userId, canViewAll));

type Contact = { email?: string | null; phone?: string | null; name?: string | null };

/** Where an emergency order goes: the chosen depot's details where set, otherwise the supplier's. */
export function emergencyOrderContact(supplier: Contact | null | undefined, depot?: Contact | null) {
  return {
    email: depot?.email?.trim() || supplier?.email?.trim() || null,
    phone: depot?.phone?.trim() || supplier?.phone?.trim() || null,
    depotName: depot?.name?.trim() || null,
  };
}
