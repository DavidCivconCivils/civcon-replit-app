import { format } from "date-fns";
import { apiRequest } from "@/lib/queryClient";
import { formatDate } from "@/lib/utils";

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

const money = (value: unknown) => `£${parseFloat(String(value ?? 0)).toFixed(2)}`;

/**
 * Exports one row per PO item to an .xlsx file.
 * Pass `null` to export every PO the user can see, or a list of ids for a subset.
 * Returns the number of item rows written (0 means nothing was exported).
 */
export async function exportPurchaseOrderItems(orderIds: number[] | null, selected: boolean): Promise<number> {
  const itemizedData = await fetchExportRows(orderIds);
  if (itemizedData.length === 0) return 0;

  const excelData = itemizedData.map((row: any) => ({
    'PO Number': row.poNumber,
    'Status': row.poStatus,
    'Issue Date': row.issueDate ? formatDate(row.issueDate) : 'Not issued',
    'Project': row.projectName,
    'Supplier': row.supplierName,
    'Requisition Number': row.requisitionNumber,
    'Item Description': row.itemDescription,
    'Quantity': row.quantity,
    'Unit': row.unit,
    'Unit Price': money(row.unitPrice),
    'Line Total': money(row.lineTotal),
    'PO Total': money(row.poTotal),
    'Approved By': row.approvedBy,
  }));

  // Lazy-load xlsx so it ships as its own chunk
  const XLSX = await import('xlsx');
  const worksheet = XLSX.utils.json_to_sheet(excelData);
  worksheet['!cols'] = [
    { wch: 12 }, { wch: 10 }, { wch: 12 }, { wch: 25 }, { wch: 25 }, { wch: 18 }, { wch: 40 },
    { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 20 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Purchase Orders');

  const date = format(new Date(), 'yyyy-MM-dd');
  XLSX.writeFile(workbook, selected ? `PO_Items_Export_Selected_${date}.xlsx` : `PO_Items_Export_${date}.xlsx`);
  return itemizedData.length;
}
