import { USER_ROLES, type UserRole } from "@shared/schema";

export const ROLE_LABELS: Record<UserRole, string> = {
  developer: "Developer",
  admin: "Administrator",
  finance: "Finance Team",
  contracts_manager: "Contracts Manager",
  financial_controller: "Financial Controller",
  project_manager: "Project Manager",
  site_manager: "Site Manager",
  requester: "Requester",
  compliance: "Compliance",
};

export const ROLE_OPTIONS = USER_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

export function getRoleDisplay(role: string): string {
  return ROLE_LABELS[role as UserRole] ?? role;
}

const ROLE_COLORS: Partial<Record<UserRole, string>> = {
  developer: "bg-slate-800 text-white",
  admin: "bg-blue-100 text-blue-800",
  finance: "bg-purple-100 text-purple-800",
  contracts_manager: "bg-orange-100 text-orange-800",
  financial_controller: "bg-indigo-100 text-indigo-800",
  project_manager: "bg-teal-100 text-teal-800",
  site_manager: "bg-amber-100 text-amber-800",
  compliance: "bg-rose-100 text-rose-800",
};

export function UserRoleBadge({ role, testId }: { role: string; testId?: string }) {
  const color = ROLE_COLORS[role as UserRole] ?? "bg-green-100 text-green-800";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${color}`}
      data-testid={testId}
    >
      {getRoleDisplay(role)}
    </span>
  );
}
