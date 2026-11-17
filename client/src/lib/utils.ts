import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { differenceInCalendarDays, format, startOfDay } from "date-fns";
import { expiryStatus } from "@shared/expiry";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | string): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(num);
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

// Parses a calendar date as local midnight. `new Date("2026-06-15")` is UTC
// midnight, which shows as the previous day west of UTC; date-only strings are
// therefore built from their parts. Timestamps are reduced to their local day.
export function parseDateOnly(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  if (typeof value === "string") {
    const match = DATE_ONLY.exec(value.trim());
    if (match) {
      const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
      return isNaN(date.getTime()) ? null : date;
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  return isNaN(date.getTime()) ? null : startOfDay(date);
}

// Whole calendar days from today (or `from`) to the date: 0 = today, negative = past.
export function daysUntil(value: Date | string | null | undefined, from: Date = new Date()): number | null {
  const date = parseDateOnly(value);
  if (!date) return null;
  return differenceInCalendarDays(date, startOfDay(from));
}

// Local 'YYYY-MM-DD' for date inputs and APIs (toISOString() shifts to UTC).
export function toDateOnlyString(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return 'N/A';

  try {
    const dateObj = typeof date === "string" && DATE_ONLY.test(date.trim())
      ? parseDateOnly(date)
      : new Date(date);
    if (!dateObj || isNaN(dateObj.getTime())) {
      return 'Invalid Date';
    }
    return format(dateObj, "MMM dd, yyyy");
  } catch {
    return 'Invalid Date';
  }
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + "...";
}

export function getInitials(firstName?: string, lastName?: string): string {
  const first = firstName ? firstName.charAt(0).toUpperCase() : "";
  const last = lastName ? lastName.charAt(0).toUpperCase() : "";
  return first + last;
}

export function getStatusColor(status: string): {
  bg: string;
  text: string;
} {
  switch (status.toLowerCase()) {
    case "active":
    case "approved":
    case "issued":
    case "success":
    case "delivered":
      return { bg: "bg-status-success", text: "text-black" };
    case "pending":
    case "in progress":
    case "warning":
      return { bg: "bg-status-warning", text: "text-black" };
    case "rejected":
    case "error":
    case "cancelled":
      return { bg: "bg-status-error", text: "text-black" };
    case "completed":
      return { bg: "bg-neutral-textLight", text: "text-black" };
    case "info":
      return { bg: "bg-status-info", text: "text-black" };
    default:
      return { bg: "bg-neutral-secondary", text: "text-black" };
  }
}

export function getRequisitionStatusConfig(status: string): {
  label: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
  icon?: string;
} {
  switch (status.toLowerCase()) {
    case "pending":
      return {
        label: "Pending Approval",
        bgColor: "bg-amber-100",
        textColor: "text-amber-800",
        borderColor: "border-amber-200",
        icon: "⏳"
      };
    case "approved":
      return {
        label: "Approved",
        bgColor: "bg-green-100",
        textColor: "text-green-800",
        borderColor: "border-green-200",
        icon: "✅"
      };
    case "contracts_approved":
      return {
        label: "Pending FC Review",
        bgColor: "bg-blue-100",
        textColor: "text-blue-800",
        borderColor: "border-blue-200",
        icon: "📝"
      };
    case "financial_controller_approved":
      return {
        label: "Pending PO",
        bgColor: "bg-indigo-100",
        textColor: "text-indigo-800",
        borderColor: "border-indigo-200",
        icon: "🧮"
      };
    case "rejected":
      return {
        label: "Rejected",
        bgColor: "bg-red-100",
        textColor: "text-red-800",
        borderColor: "border-red-200",
        icon: "❌"
      };
    case "cancelled":
      return {
        label: "Cancelled",
        bgColor: "bg-gray-100",
        textColor: "text-gray-800",
        borderColor: "border-gray-200",
        icon: "🚫"
      };
    case "processing":
      return {
        label: "Processing",
        bgColor: "bg-blue-100",
        textColor: "text-blue-800",
        borderColor: "border-blue-200",
        icon: "🔄"
      };
    case "processed":
      return {
        label: "Processed",
        bgColor: "bg-blue-100",
        textColor: "text-blue-800",
        borderColor: "border-blue-200",
        icon: "✅"
      };
    case "completed":
      return {
        label: "Completed",
        bgColor: "bg-emerald-100",
        textColor: "text-emerald-800",
        borderColor: "border-emerald-200",
        icon: "✔️"
      };
    default:
      return {
        label: status.charAt(0).toUpperCase() + status.slice(1),
        bgColor: "bg-gray-100",
        textColor: "text-gray-800",
        borderColor: "border-gray-200",
        icon: "📋"
      };
  }
}

export type CertificationStatus = 'Valid' | 'Expiring Soon' | 'Expired' | 'Revoked' | 'Suspended';

export function getCertificationStatus(cert: { status: string; expiryDate: string }): CertificationStatus {
  const dbStatus = cert.status?.toLowerCase() || '';

  if (dbStatus === 'revoked') return 'Revoked';
  if (dbStatus === 'suspended') return 'Suspended';

  const status = expiryStatus(cert.expiryDate);
  if (status === 'expired') return 'Expired';
  if (status === 'due_soon') return 'Expiring Soon';

  return 'Valid';
}

export function getCertificationStatusConfig(status: CertificationStatus): {
  label: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
  darkBgColor: string;
  darkTextColor: string;
} {
  switch (status) {
    case 'Valid':
      return {
        label: 'Valid',
        bgColor: 'bg-green-100',
        textColor: 'text-green-700',
        borderColor: 'border-green-200',
        darkBgColor: 'dark:bg-green-900/30',
        darkTextColor: 'dark:text-green-400'
      };
    case 'Expiring Soon':
      return {
        label: 'Expiring Soon',
        bgColor: 'bg-orange-100',
        textColor: 'text-orange-700',
        borderColor: 'border-orange-200',
        darkBgColor: 'dark:bg-orange-900/30',
        darkTextColor: 'dark:text-orange-400'
      };
    case 'Expired':
      return {
        label: 'Expired',
        bgColor: 'bg-red-100',
        textColor: 'text-red-700',
        borderColor: 'border-red-200',
        darkBgColor: 'dark:bg-red-900/30',
        darkTextColor: 'dark:text-red-400'
      };
    case 'Revoked':
      return {
        label: 'Revoked',
        bgColor: 'bg-gray-100',
        textColor: 'text-gray-700',
        borderColor: 'border-gray-300',
        darkBgColor: 'dark:bg-gray-700',
        darkTextColor: 'dark:text-gray-300'
      };
    case 'Suspended':
      return {
        label: 'Suspended',
        bgColor: 'bg-purple-100',
        textColor: 'text-purple-700',
        borderColor: 'border-purple-200',
        darkBgColor: 'dark:bg-purple-900/30',
        darkTextColor: 'dark:text-purple-400'
      };
    default:
      return {
        label: status,
        bgColor: 'bg-gray-100',
        textColor: 'text-gray-700',
        borderColor: 'border-gray-200',
        darkBgColor: 'dark:bg-gray-700',
        darkTextColor: 'dark:text-gray-300'
      };
  }
}

export function getPurchaseOrderStatusConfig(status: string): {
  label: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
  icon?: string;
} {
  switch (status.toLowerCase()) {
    case "draft":
      return {
        label: "Draft",
        bgColor: "bg-slate-100",
        textColor: "text-slate-800",
        borderColor: "border-slate-200",
        icon: "📝"
      };
    case "issued":
      return {
        label: "Issued",
        bgColor: "bg-blue-100",
        textColor: "text-blue-800",
        borderColor: "border-blue-200",
        icon: "📤"
      };
    case "confirmed":
      return {
        label: "Confirmed",
        bgColor: "bg-green-100",
        textColor: "text-green-800",
        borderColor: "border-green-200",
        icon: "✅"
      };
    case "delivered":
      return {
        label: "Delivered",
        bgColor: "bg-emerald-100",
        textColor: "text-emerald-800",
        borderColor: "border-emerald-200",
        icon: "📦"
      };
    case "completed":
      return {
        label: "Completed",
        bgColor: "bg-purple-100",
        textColor: "text-purple-800",
        borderColor: "border-purple-200",
        icon: "✔️"
      };
    case "cancelled":
      return {
        label: "Cancelled",
        bgColor: "bg-red-100",
        textColor: "text-red-800",
        borderColor: "border-red-200",
        icon: "❌"
      };
    case "on_hold":
      return {
        label: "On Hold",
        bgColor: "bg-amber-100",
        textColor: "text-amber-800",
        borderColor: "border-amber-200",
        icon: "⏸️"
      };
    default:
      return {
        label: status.charAt(0).toUpperCase() + status.slice(1),
        bgColor: "bg-gray-100",
        textColor: "text-gray-800",
        borderColor: "border-gray-200",
        icon: "📋"
      };
  }
}