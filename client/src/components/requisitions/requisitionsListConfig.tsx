import { Capability } from "@shared/permissions";

export type StatusCounts = {
  pending: number;
  contracts_approved: number;
  financial_controller_approved: number;
  approved: number;
  processed?: number;
  rejected: number;
  cancelled: number;
  all: number;
};

export type StatusTab = {
  value: string;
  label: string;
  status?: string;
  count: (c: StatusCounts) => number;
  activeBadge: string;
  capability?: Capability;
};

export const STATUS_TABS: StatusTab[] = [
  { value: "all", label: "All", count: (c) => c.all, activeBadge: "bg-muted text-foreground" },
  { value: "pending", label: "Pending", status: "pending", count: (c) => c.pending, activeBadge: "bg-amber-100 text-amber-700", capability: "approveContracts" },
  { value: "awaiting_fc", label: "Awaiting FC", status: "contracts_approved", count: (c) => c.contracts_approved, activeBadge: "bg-blue-100 text-blue-700", capability: "approveFinancialController" },
  { value: "ready_for_po", label: "Awaiting Finance", status: "financial_controller_approved", count: (c) => c.financial_controller_approved, activeBadge: "bg-indigo-100 text-indigo-700", capability: "approveFinal" },
  { value: "processed", label: "Processed", status: "processed", count: (c) => c.processed ?? c.approved, activeBadge: "bg-emerald-100 text-emerald-700" },
  { value: "rejected", label: "Rejected", status: "rejected", count: (c) => c.rejected, activeBadge: "bg-red-100 text-red-700" },
  { value: "cancelled", label: "Cancelled", status: "cancelled", count: (c) => c.cancelled, activeBadge: "bg-muted text-muted-foreground" },
];

export const EMPTY_COUNTS: StatusCounts = {
  pending: 0,
  contracts_approved: 0,
  financial_controller_approved: 0,
  approved: 0,
  rejected: 0,
  cancelled: 0,
  all: 0,
};

export const WORKS_TYPE_LABELS: Record<string, string> = { normal_works: "Normal Works", ce: "CE" };

// Color-coded left border for quick visual scanning
export function getStatusBorderClass(status: string) {
  switch (status.toLowerCase()) {
    case "pending":
      return "border-l-4 border-l-amber-400";
    case "contracts_approved":
      return "border-l-4 border-l-blue-400";
    case "financial_controller_approved":
      return "border-l-4 border-l-indigo-400";
    case "approved":
    case "processed":
      return "border-l-4 border-l-emerald-400";
    case "rejected":
    case "denied":
      return "border-l-4 border-l-red-400";
    case "cancelled":
      return "border-l-4 border-l-slate-300";
    default:
      return "";
  }
}

export function renderCountBadge(tab: StatusTab, statusCounts: StatusCounts, className: string) {
  const count = tab.count(statusCounts);
  return count > 0 ? <span className={className}>{count}</span> : null;
}
