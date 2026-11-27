// The PO list's search box and filter panel, newest first.
import type { PurchaseOrderFilterValues } from "./PurchaseOrderFilters";
import type { PurchaseOrderWithRelations } from "./purchaseOrderListTypes";

export function filterPurchaseOrders(orders: PurchaseOrderWithRelations[], searchTerm: string, filters: PurchaseOrderFilterValues) {
  const search = searchTerm.toLowerCase();
  return orders.filter((order) => {
    if (search) {
      const matchesSearch = [
        order.poNumber,
        order.requisition?.requisitionNumber,
        order.supplier?.name,
        order.project?.contractNumber,
        order.project?.name,
      ].some((value) => (value || "").toLowerCase().includes(search));
      if (!matchesSearch) return false;
    }
    if (filters.status !== "all" && order.status !== filters.status) return false;
    if (filters.supplier !== "all" && order.supplier?.id?.toString() !== filters.supplier) return false;
    if (filters.project !== "all" && order.project?.id?.toString() !== filters.project) return false;
    if (filters.approvedBy !== "all" && order.approvedById !== filters.approvedBy) return false;
    if (filters.worksType !== "all" && order.requisition?.worksType !== filters.worksType) return false;
    if (filters.quickbooks === "attention" && !order.qbAttention) return false;
    if (filters.quickbooks === "in" && order.qbSyncStatus !== "sent" && order.qbSyncStatus !== "manual") return false;
    return true;
  }).sort((a, b) =>
    // Newest first. Pending POs have no issueDate yet — fall back to createdAt.
    new Date(b.issueDate ?? b.createdAt ?? 0).getTime() - new Date(a.issueDate ?? a.createdAt ?? 0).getTime());
}
