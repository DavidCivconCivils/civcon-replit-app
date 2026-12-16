import { format } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { columnWidths, purchaseOrderExportRow } from "./purchaseOrderExportRows";

// Keep each GET URL well under typical 8KB limits.
const IDS_PER_REQUEST = 200;

async function fetchExportRows(orderIds: number[] | null): Promise<any[]> {
  if (!orderIds) {
    const res = await apiRequest("GET", "/api/purchase-orders/export-items");
    return res.json();
  }
  const rows: any[] = [];
  for (let i = 0; i < orderIds.length; i += IDS_PER_REQUEST) {
    const chunk = orderIds.slice(i, i + IDS_PER_REQUEST).join(",");
    const res = await apiRequest("GET", `/api/purchase-orders/export-items?ids=${chunk}`);
    rows.push(...(await res.json()));
  }
  return rows;
}

/**
 * Exports one row per PO item to an .xlsx file.
 * Pass `null` to export every PO the user can see, or a list of ids for a subset.
 * Returns the number of item rows written (0 means nothing was exported).
 */
export async function exportPurchaseOrderItems(orderIds: number[] | null, selected: boolean): Promise<number> {
  const itemizedData = await fetchExportRows(orderIds);
  if (itemizedData.length === 0) return 0;

  const excelData = itemizedData.map(purchaseOrderExportRow);

  // Lazy-load xlsx so it ships as its own chunk
  const XLSX = await import('xlsx');
  const worksheet = XLSX.utils.json_to_sheet(excelData);
  worksheet['!cols'] = columnWidths(excelData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Purchase Orders');

  const date = format(new Date(), 'yyyy-MM-dd');
  XLSX.writeFile(workbook, selected ? `PO_Items_Export_Selected_${date}.xlsx` : `PO_Items_Export_${date}.xlsx`);
  return itemizedData.length;
}
