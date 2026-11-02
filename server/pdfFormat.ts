// Pure formatting rules for requisition / purchase order PDFs (unit-tested without jsPDF).

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const quantityFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 3 });

/** Money value (numeric string or number) to pence, avoiding float drift. Invalid values count as 0. */
export function toPence(value: string | number | null | undefined): number {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? "").replace(/[£,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function formatPence(pence: number): string {
  return gbp.format(pence / 100);
}

export function formatGBP(value: string | number | null | undefined): string {
  return formatPence(toPence(value));
}

export function formatQuantity(value: string | number | null | undefined): string {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? quantityFormat.format(n) : String(value ?? "");
}

/** Document total: the stored line totals summed in pence, or the stored document total when there are no lines. */
export function documentTotalPence(items: { totalPrice?: string | number | null }[], storedTotal?: string | number | null): number {
  if (items.length === 0) return toPence(storedTotal);
  return items.reduce((sum, item) => sum + toPence(item.totalPrice), 0);
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  contracts_approved: "Contracts Approved",
  financial_controller_approved: "Financial Controller Approved",
  approved: "Approved",
  processed: "Processed",
  issued: "Issued",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export function statusLabel(status: string | null | undefined): string {
  const key = String(status ?? "").trim().toLowerCase();
  if (!key) return "—";
  return STATUS_LABELS[key] ?? key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function personName(user?: { firstName?: string | null; lastName?: string | null; email?: string | null } | null): string | null {
  if (!user) return null;
  const name = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  return name || user.email || null;
}

/** "Project name (contract)" without empty parentheses when there is no contract number. */
export function projectLabel(project: { name: string; contractNumber?: string | null }): string {
  const contract = project.contractNumber?.trim();
  return contract ? `${project.name} (${contract})` : project.name;
}

/** "28 Oct 2026" from a YYYY-MM-DD string or Date, without the date-only value shifting across time zones. */
export function formatDocDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else {
    const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    date = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)) : new Date(value);
  }
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/London" });
}

/** Delivery address parts with phone numbers and contact names removed (those are printed separately). */
export function deliveryAddressLines(address: string | null | undefined): string[] {
  return String(address ?? "")
    .split(/,|\r?\n/)
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      const lower = part.toLowerCase();
      return !lower.includes("contact:") &&
        !lower.includes("phone:") &&
        !lower.includes("tel:") &&
        !lower.startsWith("contact ") &&
        !lower.startsWith("phone ") &&
        !lower.startsWith("tel ") &&
        !/^\d{5,}$/.test(part.replace(/\s/g, "")) &&
        !/^[0-9\s\-+()]{8,}$/.test(part);
    });
}

/** Image format from file contents, for jsPDF.addImage. */
export function imageFormat(data: Buffer): "PNG" | "JPEG" | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "PNG";
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "JPEG";
  return null;
}
