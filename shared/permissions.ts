// Permission catalogue for role-based access control.
//
// Every capability in the app is a permission key. Each role is granted a set of keys;
// the Administrator role always holds every permission. Defaults below reproduce what each
// role could do before permissions became editable, and an administrator can then change
// them from Settings > Roles & permissions (overrides are stored in `role_permissions`).

export const ROLES = [
  "developer",
  "admin",
  "finance",
  "contracts_manager",
  "financial_controller",
  "project_manager",
  "site_manager",
  "requester",
  "compliance",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_META: Record<Role, { label: string; description: string }> = {
  developer: {
    label: "Developer",
    description: "Bypasses every restriction: all permissions, every company, no limits. Receives issue reports. Only a developer can grant or change this role.",
  },
  admin: {
    label: "Administrator",
    description: "Full access to everything. Always holds every permission and cannot be restricted.",
  },
  finance: {
    label: "Finance Team",
    description: "Raises and issues purchase orders, manages supplier finance, reconciles emergency POs.",
  },
  contracts_manager: {
    label: "Contracts Manager",
    description: "First approver for requisitions (contracts approval) and oversees projects and suppliers.",
  },
  financial_controller: {
    label: "Financial Controller",
    description: "Second approver for requisitions and controls project status and purchase order deletion.",
  },
  project_manager: {
    label: "Project Manager",
    description: "Runs projects and the training matrix, and raises requisitions for their sites.",
  },
  site_manager: {
    label: "Site Manager",
    description: "One level above Requester: everything a requester can do, plus the daily expired-cards alert.",
  },
  requester: {
    label: "Requester",
    description: "Raises requisitions and sees their own. The default role for site staff.",
  },
  compliance: {
    label: "Compliance",
    description: "Maintains insurance and compliance records and sends compliance reminders.",
  },
};

export type PermissionDef = {
  key: string;
  label: string;
  description: string;
  module: string;
  /** Roles that hold this permission by default. Admin is always added automatically. */
  defaults: Role[];
  /** Security-critical: only Administrator can ever hold it, so it cannot be delegated. */
  adminOnly?: boolean;
};

const ALL: Role[] = [...ROLES];
const MANAGEMENT: Role[] = ["admin", "finance", "contracts_manager", "financial_controller", "project_manager"];
const FINANCE_SIDE: Role[] = ["admin", "finance", "financial_controller"];

export const PERMISSION_MODULES = [
  "Dashboard & reports",
  "Projects",
  "Suppliers & catalogue",
  "Subcontractors",
  "Requisitions",
  "Purchase orders",
  "Emergency breakdown",
  "Fleet",
  "Training matrix",
  "Compliance",
  "Calendar",
  "Finance & integrations",
  "Logs & email",
  "Administration",
] as const;

export const PERMISSIONS: PermissionDef[] = [
  // Dashboard & reports
  { key: "dashboard.view", module: "Dashboard & reports", label: "View dashboard", description: "See dashboard statistics and top projects.", defaults: ALL },
  { key: "reports.view", module: "Dashboard & reports", label: "View reports", description: "Open expenditure, status, supplier and trend reports.", defaults: ALL },

  // Projects
  { key: "projects.view", module: "Projects", label: "View projects", description: "See the project list and project details.", defaults: ALL },
  { key: "projects.create", module: "Projects", label: "Create projects", description: "Add new projects.", defaults: MANAGEMENT },
  { key: "projects.edit", module: "Projects", label: "Edit projects", description: "Change project details.", defaults: MANAGEMENT },
  { key: "projects.delete", module: "Projects", label: "Delete projects", description: "Permanently remove projects.", defaults: FINANCE_SIDE },
  { key: "projects.control_status", module: "Projects", label: "Change project status", description: "Open, close or put projects on hold. Closed projects block ordering.", defaults: ["admin", "financial_controller"] },
  { key: "projects.manage_suppliers", module: "Projects", label: "Manage preferred suppliers", description: "Add, edit and remove a project's preferred suppliers.", defaults: MANAGEMENT },
  { key: "projects.manage_delivery", module: "Projects", label: "Manage delivery addresses", description: "Add, edit and remove project delivery locations.", defaults: MANAGEMENT },

  // Suppliers & catalogue
  { key: "suppliers.view", module: "Suppliers & catalogue", label: "View suppliers", description: "See suppliers, depots and items.", defaults: ALL },
  { key: "suppliers.create", module: "Suppliers & catalogue", label: "Create suppliers", description: "Add new suppliers.", defaults: MANAGEMENT },
  { key: "suppliers.edit", module: "Suppliers & catalogue", label: "Edit suppliers", description: "Change supplier details, categories and status.", defaults: MANAGEMENT },
  { key: "suppliers.delete", module: "Suppliers & catalogue", label: "Delete suppliers", description: "Permanently remove suppliers.", defaults: FINANCE_SIDE },
  { key: "suppliers.manage_depots", module: "Suppliers & catalogue", label: "Manage supplier depots", description: "Add, edit and remove supplier depots.", defaults: MANAGEMENT },
  { key: "suppliers.manage_items", module: "Suppliers & catalogue", label: "Manage supplier items", description: "Add, edit and remove items on a supplier's price list.", defaults: MANAGEMENT },
  { key: "suppliers.import_export", module: "Suppliers & catalogue", label: "Import / export suppliers", description: "Bulk import suppliers and export the supplier list.", defaults: MANAGEMENT },
  { key: "suppliers.audit_trail", module: "Suppliers & catalogue", label: "View supplier audit trail", description: "See the history of supplier changes.", defaults: FINANCE_SIDE },
  { key: "suppliers.merge", module: "Suppliers & catalogue", label: "Merge suppliers", description: "Combine duplicate suppliers into one.", defaults: ["admin"] },
  { key: "catalog.view", module: "Suppliers & catalogue", label: "Browse catalogue", description: "Search items across supplier price lists.", defaults: ALL },

  // Subcontractors
  { key: "subcontractors.view", module: "Subcontractors", label: "View subcontractors", description: "See subcontractors, certifications and compliance status.", defaults: ALL },
  { key: "subcontractors.manage", module: "Subcontractors", label: "Manage subcontractors", description: "Create, edit and delete subcontractors and their certifications.", defaults: [...MANAGEMENT, "compliance"] },
  { key: "subcontractors.send_reminders", module: "Subcontractors", label: "Send insurance reminders", description: "Email subcontractors about expiring insurance.", defaults: ["admin", "finance", "compliance"] },

  // Requisitions
  { key: "requisitions.view_own", module: "Requisitions", label: "View own requisitions", description: "See requisitions you raised.", defaults: ALL },
  { key: "requisitions.view_all", module: "Requisitions", label: "View all requisitions", description: "See every user's requisitions.", defaults: MANAGEMENT },
  { key: "requisitions.create", module: "Requisitions", label: "Create requisitions", description: "Raise new requisitions.", defaults: ALL },
  { key: "requisitions.edit", module: "Requisitions", label: "Edit requisitions", description: "Edit existing requisitions and their items.", defaults: ["admin", "finance"] },
  { key: "requisitions.tag_works_type", module: "Requisitions", label: "Tag works type", description: "Set the works type on a requisition.", defaults: ["admin", "finance"] },
  { key: "requisitions.approve_contracts", module: "Requisitions", label: "Approve: contracts step", description: "Approve or reject a pending requisition at the contracts stage.", defaults: ["admin", "contracts_manager"] },
  { key: "requisitions.approve_financial", module: "Requisitions", label: "Approve: financial controller step", description: "Approve or reject a requisition at the financial controller stage.", defaults: ["admin", "financial_controller"] },
  { key: "requisitions.raise_po", module: "Requisitions", label: "Final approval / raise PO", description: "Give final approval and raise the purchase order from a requisition.", defaults: FINANCE_SIDE },

  // Purchase orders
  { key: "purchase_orders.view", module: "Purchase orders", label: "View purchase orders", description: "See purchase orders and download their PDFs.", defaults: MANAGEMENT },
  { key: "purchase_orders.create", module: "Purchase orders", label: "Create purchase orders", description: "Create purchase orders.", defaults: FINANCE_SIDE },
  { key: "purchase_orders.issue", module: "Purchase orders", label: "Issue purchase orders", description: "Issue pending purchase orders.", defaults: FINANCE_SIDE },
  { key: "purchase_orders.edit", module: "Purchase orders", label: "Edit purchase orders", description: "Change purchase order details.", defaults: FINANCE_SIDE },
  { key: "purchase_orders.delete", module: "Purchase orders", label: "Delete purchase orders", description: "Permanently remove purchase orders.", defaults: ["admin", "financial_controller"] },
  { key: "purchase_orders.email", module: "Purchase orders", label: "Email purchase orders", description: "Send purchase orders to suppliers and see email status.", defaults: MANAGEMENT.concat("site_manager", "requester") },
  { key: "purchase_orders.export", module: "Purchase orders", label: "Export purchase orders", description: "Export item lists and WCS files.", defaults: MANAGEMENT },
  { key: "purchase_orders.audit_trail", module: "Purchase orders", label: "View purchase order audit trail", description: "See the history of changes to purchase orders.", defaults: ["admin"] },

  // Emergency breakdown
  { key: "emergency.create", module: "Emergency breakdown", label: "Raise emergency POs", description: "Use the emergency breakdown form (within the weekly allowance).", defaults: ALL },
  { key: "emergency.view_all", module: "Emergency breakdown", label: "View all emergency POs", description: "See emergency POs awaiting reconciliation and everyone's weekly usage.", defaults: ["admin", "finance"] },
  { key: "emergency.reconcile", module: "Emergency breakdown", label: "Reconcile emergency POs", description: "Match emergency POs against QuickBooks.", defaults: ["admin", "finance"] },

  // Fleet
  { key: "vehicles.view", module: "Fleet", label: "View fleet", description: "See vehicles, MOT and tax data.", defaults: ALL },
  { key: "vehicles.manage", module: "Fleet", label: "Manage vehicles", description: "Add, edit and delete vehicles.", defaults: MANAGEMENT },
  { key: "vehicles.tracking", module: "Fleet", label: "View vehicle tracking", description: "See live vehicle locations, journeys and driver behaviour from RAM Tracking.", defaults: MANAGEMENT },

  // Training matrix
  { key: "training.view", module: "Training matrix", label: "View training matrix", description: "See employees, certifications and the training dashboard.", defaults: ALL },
  { key: "training.manage", module: "Training matrix", label: "Manage training records", description: "Create, edit and delete employees, certifications, certification types and job roles.", defaults: ["admin", "project_manager"] },
  { key: "training.send_reminders", module: "Training matrix", label: "Send training reminders", description: "Email employees about expiring certificates.", defaults: ["admin"] },

  // Compliance
  { key: "compliance.view", module: "Compliance", label: "View compliance", description: "See insurance and compliance records.", defaults: ALL },
  { key: "compliance.manage", module: "Compliance", label: "Manage compliance records", description: "Create, edit and delete insurance and compliance records.", defaults: ["admin", "compliance"] },
  { key: "compliance.send_reminders", module: "Compliance", label: "Send compliance reminders", description: "Email reminders about expiring compliance documents.", defaults: ["admin", "compliance"] },

  // Calendar
  { key: "calendar.view", module: "Calendar", label: "View calendar", description: "See the management calendar of expiries and events.", defaults: ALL },

  // Finance & integrations
  { key: "quickbooks.view", module: "Finance & integrations", label: "View QuickBooks status", description: "See whether QuickBooks is connected and list its customers.", defaults: FINANCE_SIDE },
  { key: "quickbooks.manage", module: "Finance & integrations", label: "Connect / disconnect QuickBooks", description: "Link or unlink the QuickBooks company.", defaults: ["admin"], adminOnly: true },
  { key: "quickbooks.push", module: "Finance & integrations", label: "Send / retry POs to QuickBooks", description: "Send an issued purchase order to QuickBooks again if it failed or was not sent.", defaults: FINANCE_SIDE },
  { key: "company_settings.manage", module: "Finance & integrations", label: "Edit company details", description: "Change the company name, address and contact details printed on requisitions and POs.", defaults: FINANCE_SIDE },

  // Logs & email
  { key: "email_logs.view", module: "Logs & email", label: "View email logs", description: "See the log of emails the system has sent.", defaults: ["admin", "finance"] },
  { key: "email_queue.view", module: "Logs & email", label: "View email queue", description: "See queued, sent and failed emails.", defaults: ["admin", "finance"] },
  { key: "email_queue.manage", module: "Logs & email", label: "Manage email queue", description: "Retry, delete and process queued emails.", defaults: ["admin", "finance"] },
  { key: "email_tracking.view", module: "Logs & email", label: "View email tracking", description: "See email open tracking and statistics.", defaults: ["admin", "finance", "contracts_manager"] },
  { key: "system_logs.view", module: "Logs & email", label: "View activity log", description: "See the system activity log.", defaults: ["admin", "finance"] },
  { key: "error_logs.view", module: "Logs & email", label: "View error logs", description: "See application error logs.", defaults: ["admin"], adminOnly: true },
  { key: "error_logs.delete", module: "Logs & email", label: "Delete error logs", description: "Clear application error logs.", defaults: ["admin"], adminOnly: true },

  // Administration
  { key: "users.view", module: "Administration", label: "View users", description: "See the user list, sessions and who is online.", defaults: ["admin"], adminOnly: true },
  { key: "users.manage", module: "Administration", label: "Manage users", description: "Create, edit, delete users and force a sign-out.", defaults: ["admin"], adminOnly: true },
  { key: "companies.manage", module: "Administration", label: "Manage companies", description: "Add and edit companies and choose which users can access each one.", defaults: ["admin"], adminOnly: true },
  { key: "outstanding.digest", module: "Dashboard & reports", label: "Daily 'waiting for you' email", description: "A weekday morning email listing requisitions and POs waiting for you in every company you work in (only sent when something is waiting).", defaults: ALL },
  { key: "outstanding.weekly_summary", module: "Dashboard & reports", label: "Weekly outstanding summary", description: "A Monday email showing, for every company, what's waiting at each stage and the longest waits.", defaults: ["admin"] },
  { key: "issues.report", module: "Administration", label: "Report issues", description: "Use the Report issue button to email a problem to the developers.", defaults: ALL },
  { key: "changelog.view", module: "Administration", label: "View what's new", description: "See release notes that apply to you.", defaults: ALL },
  { key: "changelog.manage", module: "Administration", label: "Manage release notes", description: "Create release notes and email updates to users.", defaults: ["admin"] },
  { key: "report_settings.manage", module: "Administration", label: "Manage report emails", description: "Choose who receives the daily compliance report and expired training cards alert.", defaults: ["admin"] },
  { key: "system.maintenance", module: "Administration", label: "System maintenance", description: "Run test emails and data migration tools.", defaults: ["admin"], adminOnly: true },
  { key: "permissions.manage", module: "Administration", label: "Manage roles & permissions", description: "Change what each role can do. Always Administrator only.", defaults: ["admin"], adminOnly: true },
];

export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);
export type PermissionKey = (typeof PERMISSIONS)[number]["key"];

const PERMISSION_BY_KEY = new Map(PERMISSIONS.map((p) => [p.key, p]));

export function getPermissionDef(key: string): PermissionDef | undefined {
  return PERMISSION_BY_KEY.get(key);
}

export function isKnownPermission(key: string): boolean {
  return PERMISSION_BY_KEY.has(key);
}

export function isKnownRole(role: string): role is Role {
  return (ROLES as readonly string[]).includes(role);
}

/** Roles that hold every permission and can't be restricted. */
export function hasFullAccess(role: string | null | undefined): boolean {
  return role === "admin" || role === "developer";
}

/** The developer role bypasses everything, including company access and limits. */
export function isDeveloper(role: string | null | undefined): boolean {
  return role === "developer";
}

/** Whether a role holds a permission by default (before any administrator override). */
export function isGrantedByDefault(role: string, key: string): boolean {
  if (hasFullAccess(role)) return true;
  const def = PERMISSION_BY_KEY.get(key);
  return !!def && !def.adminOnly && def.defaults.includes(role as Role);
}

/**
 * Resolve the full permission set for a role: admin gets everything, admin-only keys are never
 * delegated, otherwise an explicit override wins over the default.
 */
export function resolveRolePermissions(role: string, overrides: Map<string, boolean> | Record<string, boolean>): Set<string> {
  const get = (key: string) => (overrides instanceof Map ? overrides.get(key) : overrides[key]);
  const result = new Set<string>();
  for (const def of PERMISSIONS) {
    if (hasFullAccess(role)) {
      result.add(def.key);
      continue;
    }
    if (def.adminOnly) continue;
    const override = get(def.key);
    if (override === undefined ? isGrantedByDefault(role, def.key) : override) result.add(def.key);
  }
  return result;
}

// Workflow states from which a requisition may still be rejected or cancelled.
// Once a PO is issued (processed) or the requisition is closed, it must be
// handled through the PO instead.
export const OPEN_REQUISITION_STATUSES = ["pending", "contracts_approved", "financial_controller_approved"] as const;

export function isOpenRequisitionStatus(status: string | null | undefined): boolean {
  return (OPEN_REQUISITION_STATUSES as readonly string[]).includes((status ?? "").toLowerCase());
}

// The status a requisition must be in before each approval step can be taken.
export const REQUISITION_STEP_FROM_STATUS: Record<string, string> = {
  contracts_approved: "pending",
  financial_controller_approved: "contracts_approved",
  approved: "financial_controller_approved",
};

const REQUISITION_STATUS_LABELS: Record<string, string> = {
  pending: "awaiting contracts approval",
  contracts_approved: "awaiting Financial Controller approval",
  financial_controller_approved: "awaiting a purchase order",
  approved: "approved",
  processed: "PO issued",
  rejected: "rejected",
  cancelled: "cancelled",
};

export function requisitionStatusLabel(status: string | null | undefined): string {
  const s = (status ?? "").toLowerCase();
  return REQUISITION_STATUS_LABELS[s] ?? s;
}

/**
 * Why a user who HOLDS the permission for a step still can't take it: the requisition has
 * already moved on (someone else approved/rejected/cancelled it). Null if the step is allowed
 * from the current status.
 */
export function requisitionAlreadyMovedOn(step: string, currentStatus: string | null | undefined): string | null {
  const current = (currentStatus ?? "").toLowerCase();
  if (step === "rejected") return isOpenRequisitionStatus(current) ? null : `This requisition is already ${requisitionStatusLabel(current)}.`;
  const from = REQUISITION_STEP_FROM_STATUS[step];
  if (!from || current === from) return null;
  return `This requisition has already moved on: it is now ${requisitionStatusLabel(current)}. Refresh to see the latest.`;
}

// Requester may cancel their own open requisition; admin/developer may cancel any open one.
export function canCancelRequisition(role: string | null | undefined, isOwner: boolean, status: string | null | undefined): boolean {
  return isOpenRequisitionStatus(status) && (isOwner || hasFullAccess(role));
}
