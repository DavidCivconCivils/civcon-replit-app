// Single source of truth for who may do what. Used by both the server (to
// enforce) and the client (to decide which buttons to show), so the two can
// never drift apart again.
import type { UserRole } from "./schema";

type Role = UserRole | string | null | undefined;

const roles = <T extends UserRole[]>(...r: T) => r;

export const ROLE_GROUPS = {
  // See every requisition / purchase order in the company (others see their own).
  viewAllProcurement: roles("admin", "finance", "contracts_manager", "financial_controller", "project_manager"),
  // Approval chain stages. Admin may act at every stage (segregation of duties
  // relaxed for admin by the owner); everyone else is limited to their stage.
  approveContracts: roles("admin", "contracts_manager"),
  approveFinancialController: roles("admin", "financial_controller"),
  approveFinal: roles("admin", "finance", "financial_controller"),
  rejectRequisition: roles("admin", "contracts_manager", "financial_controller", "finance"),
  // Edit a requisition's header/items after submission.
  editRequisition: roles("admin", "finance"),
  // Tag a requisition with a works type.
  tagWorksType: roles("admin", "finance", "project_manager"),
  // Create / edit / issue / delete / email purchase orders.
  managePurchaseOrders: roles("admin", "finance", "financial_controller"),
  // Create and edit master data (projects, suppliers, depots, delivery addresses,
  // subcontractors, vehicles). Requesters can still add supplier catalogue items
  // from the requisition form.
  editMasterData: roles("admin", "finance", "contracts_manager", "financial_controller", "project_manager", "site_manager", "compliance"),
  // Destructive master-data actions: delete, merge, bulk import.
  deleteMasterData: roles("admin", "finance", "contracts_manager", "financial_controller", "project_manager"),
  // Training matrix and certification types.
  manageTraining: roles("admin", "project_manager", "compliance"),
  // Insurance / compliance documents.
  manageCompliance: roles("admin", "compliance", "finance"),
  // Reports, spend dashboards, email tracking.
  viewReports: roles("admin", "finance", "contracts_manager", "financial_controller", "project_manager"),
  viewEmailTracking: roles("admin", "finance", "contracts_manager", "financial_controller"),
  // Emergency PO reconciliation.
  reconcileEmergencyPos: roles("admin", "finance", "financial_controller"),
  // User and company administration.
  admin: roles("admin"),
} as const;

export type Capability = keyof typeof ROLE_GROUPS;

export function can(role: Role, capability: Capability): boolean {
  if (!role) return false;
  return (ROLE_GROUPS[capability] as readonly string[]).includes(role);
}

// Workflow states from which a requisition may still be rejected or cancelled.
// Once a PO is issued (processed) or the requisition is closed, it must be
// handled through the PO instead.
export const OPEN_REQUISITION_STATUSES = ["pending", "contracts_approved", "financial_controller_approved"] as const;

export function isOpenRequisitionStatus(status: string | null | undefined): boolean {
  return (OPEN_REQUISITION_STATUSES as readonly string[]).includes((status ?? "").toLowerCase());
}

// Requester may cancel their own open requisition; admin may cancel any open one.
export function canCancelRequisition(role: Role, isOwner: boolean, status: string | null | undefined): boolean {
  return isOpenRequisitionStatus(status) && (isOwner || role === "admin");
}

export function canViewRequisition(role: Role, isOwner: boolean): boolean {
  return isOwner || can(role, "viewAllProcurement");
}
