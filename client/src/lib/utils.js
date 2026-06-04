import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { format } from "date-fns";
export function cn(...inputs) {
    return twMerge(clsx(inputs));
}
export function formatCurrency(amount) {
    const num = typeof amount === "string" ? parseFloat(amount) : amount;
    return new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP",
    }).format(num);
}
export function formatDate(date) {
    if (!date)
        return 'N/A';
    try {
        const dateObj = new Date(date);
        if (isNaN(dateObj.getTime())) {
            return 'Invalid Date';
        }
        return format(dateObj, "MMM dd, yyyy");
    }
    catch (error) {
        console.error('Error formatting date:', error);
        return 'Invalid Date';
    }
}
export function truncateText(text, maxLength) {
    if (text.length <= maxLength)
        return text;
    return text.slice(0, maxLength) + "...";
}
export function getInitials(firstName, lastName) {
    const first = firstName ? firstName.charAt(0).toUpperCase() : "";
    const last = lastName ? lastName.charAt(0).toUpperCase() : "";
    return first + last;
}
export function getStatusColor(status) {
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
export function getRequisitionStatusConfig(status) {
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
export function getCertificationStatus(cert) {
    const dbStatus = cert.status?.toLowerCase() || '';
    if (dbStatus === 'revoked')
        return 'Revoked';
    if (dbStatus === 'suspended')
        return 'Suspended';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiryDate = new Date(cert.expiryDate);
    expiryDate.setHours(0, 0, 0, 0);
    if (expiryDate < today)
        return 'Expired';
    const thirtyDaysFromNow = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (expiryDate <= thirtyDaysFromNow)
        return 'Expiring Soon';
    return 'Valid';
}
export function getCertificationStatusConfig(status) {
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
export function getPurchaseOrderStatusConfig(status) {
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
