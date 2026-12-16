import { format } from "date-fns";
import { formatDate } from "../../lib/utils";
import { calculateOrderPerformance } from "../../lib/orderPerformance";
import { deliveryDisplay } from "../../../../shared/delivery";
import { QB_ATTENTION_LABEL, type QbAttention } from "../../../../shared/quickbooksFlag";
import { formatWait, requisitionTimeline } from "../../../../shared/turnaround";

const money = (value: unknown) => `£${parseFloat(String(value ?? 0)).toFixed(2)}`;
const date = (value: string | null | undefined) => (value ? formatDate(value) : "");
const dateTime = (value: Date | string | null | undefined) => (value ? format(new Date(value), "dd MMM yyyy HH:mm") : "");

const WORKS_TYPES: Record<string, string> = { ce: "CE", normal_works: "Normal Works" };

function quickBooksState(po: any): string {
  if (po.qbAttention) return QB_ATTENTION_LABEL[po.qbAttention as QbAttention];
  if (po.qbSyncStatus === "manual") return "Entered by hand";
  return po.qbPoId ? "In QuickBooks" : "Not in QuickBooks";
}

/** One spreadsheet row for one PO line. The keys are the column headings, in order. */
export function purchaseOrderExportRow({ po, requisition, item, email }: any): Record<string, string> {
  const req = requisition ?? {};
  const [, cm, fc, raised] = requisitionTimeline(req, po);
  const took = (hours: number | null) => (hours === null ? "" : formatWait(hours));
  const delivery = deliveryDisplay(req.deliveryMethod);
  const performance = req.createdAt && req.deliveryDate ? calculateOrderPerformance(req.createdAt, req.deliveryDate) : null;

  return {
    "PO Number": po.poNumber ?? "",
    "Status": po.status ?? "",
    "Issue Date": po.issueDate ? formatDate(po.issueDate) : "Not issued",
    "Project": po.project?.name ?? "",
    "Supplier": po.supplier?.name ?? "",
    "Requisition Number": req.requisitionNumber ?? "",
    "Item Description": item.description ?? "",
    "Quantity": String(item.quantity ?? ""),
    "Unit": item.unit ?? "",
    "Unit Price": money(item.unitPrice),
    "Line Total": money(item.totalPrice),
    "PO Total": money(po.totalAmount),
    "Approved By": po.approvedByName ?? "",
    "Project Contract": po.project?.contractNumber ?? "",
    "Works Type": WORKS_TYPES[req.worksType] ?? "",
    "Supplier Order Number": po.orderNumber ?? "",
    "Requisition Date": date(req.requestDate),
    "Requested By": req.requestedByName ?? "",
    "Requisition Submitted": dateTime(req.createdAt),
    "Contracts Manager": cm.who ?? "",
    "CM Approved": dateTime(cm.at),
    "CM Took": took(cm.tookHours),
    "Financial Controller": fc.who ?? "",
    "FC Approved": dateTime(fc.at),
    "FC Took": took(fc.tookHours),
    "PO Raised By": raised.who ?? "",
    "PO Raised": dateTime(raised.at),
    "PO Raise Took": took(raised.tookHours),
    "Performance": performance?.performanceLabel ?? "",
    "Delivery Method": req.deliveryMethod ? delivery.methodLabel : "",
    "Delivery Date": date(req.deliveryDate),
    "Delivery Address": delivery.hasAddress ? req.deliveryAddress ?? "" : "",
    "Delivery Instructions": req.deliveryInstructions ?? "",
    "FC Note": po.financialControllerNote ?? req.financialControllerNote ?? "",
    "Email Status": email?.status ?? "",
    "Emailed To": email?.to ?? "",
    "Last Emailed": dateTime(email?.sentAt),
    "QuickBooks": quickBooksState(po),
  };
}

/** Each column wide enough for its longest value or heading, within reason. */
export function columnWidths(rows: Record<string, string>[]): { wch: number }[] {
  return Object.keys(rows[0] ?? {}).map((key) => ({
    wch: Math.min(60, rows.reduce((width, row) => Math.max(width, row[key].length), key.length) + 2),
  }));
}
