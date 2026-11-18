// Helpers shared by the route modules: email branding, formatting, validation
// schemas and visibility rules.
import { type Request, type Response } from "express";
import { execFile } from "child_process";
import { promisify } from "util";
import { storage } from "../storage";
import { can } from "../permissions";
import { z } from "zod";
import { insertProjectSchema, insertSupplierSchema, insertVehicleSchema, insertInsuranceDocumentSchema, USER_ROLES } from "@shared/schema";
import { inTransaction } from "../dbTransaction";
import { getCurrentCompany } from "../companies";

// Branding for outgoing emails: the active company's name and team addresses.
export async function companyName(): Promise<string> {
  return (await getCurrentCompany())?.name ?? 'Civcon Civil Engineering Ltd';
}
export async function companyProcurementEmail(): Promise<string> {
  const company = await getCurrentCompany();
  return company?.procurementEmail || company?.email || process.env.PROCUREMENT_EMAIL || 'procurement@civconcivils.co.uk';
}
export async function companyComplianceEmail(): Promise<string> {
  const company = await getCurrentCompany();
  return company?.complianceEmail || await companyProcurementEmail();
}

export const execFileAsync = promisify(execFile);

// Today's calendar date in the UK as YYYY-MM-DD.
export function ukDateString(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

// The project delivery address chosen on a requisition, for its PDF; null if none or on error.
export async function loadDeliveryAddressRecord(
  requisition: { projectDeliveryAddressId?: number | null } | null | undefined
) {
  if (!requisition?.projectDeliveryAddressId) return null;
  try {
    return (await storage.getProjectDeliveryAddress(requisition.projectDeliveryAddressId)) || null;
  } catch (error) {
    console.error('Error loading project delivery address for PDF:', error);
    return null;
  }
}

// POs a user may see: everything for management roles, otherwise only the ones
// raised from their own requisitions.
export async function visiblePurchaseOrders<T extends { requisition?: { requestedById?: string | null } | null }>(orders: T[], user: { id: string; role: string }): Promise<T[]> {
  if (await can(user, 'purchase_orders.view')) return orders;
  return orders.filter(order => order.requisition?.requestedById === user.id);
}

// Insurance document fields a client may set; links must be ordinary web links.
export const insuranceDocumentRequestSchema = insertInsuranceDocumentSchema.omit({ addedById: true }).extend({
  name: z.string().trim().min(1, "Name is required").max(255),
  type: z.string().trim().min(1, "Type is required").max(100),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expiry date must be a date"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be a date").nullable().optional(),
  documentUrl: z.string().trim().max(500).url("Document link must be a web address")
    .refine(url => /^https?:\/\//i.test(url), "Document link must start with http:// or https://")
    .nullable().optional().or(z.literal('').transform(() => null)),
});

// Vehicle fields a client may set; cached MOT data is written only by the server.
// Status is a closed list: a typo such as "Active" would silently drop a vehicle from every alert.
export const VEHICLE_STATUSES = ["active", "inactive", "maintenance"] as const;
export const vehicleRequestSchema = insertVehicleSchema
  .omit({
    motData: true, motDataFetchedAt: true,
    // Telematics fields come from the RAM Tracking sync only.
    ramVehicleId: true, odometerMiles: true, odometerUpdatedAt: true, lastLat: true, lastLng: true,
    lastAddress: true, lastSeenAt: true, lastEvent: true, trackedDriver: true,
  })
  .extend({ status: z.enum(VEHICLE_STATUSES).default("active") });

// Catalogue item fields a client may set; the supplier comes from the URL.
export const supplierItemRequestSchema = z.object({
  itemName: z.string().trim().min(1, "Item name is required").max(255),
  description: z.string().nullable().optional(),
  unitPrice: z.coerce.number().min(0, "Unit price must be 0 or greater").max(9999999999).transform(v => v.toFixed(2)),
  unit: z.string().trim().min(1, "Unit is required").max(50),
  keywords: z.string().nullable().optional(),
});

// One CSV cell: quoted, with formula-looking values neutralised for spreadsheets.
export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

// Supplier fields a client may set; creator and owner come from the session.
export const supplierRequestSchema = insertSupplierSchema.omit({ createdBy: true, userId: true }).extend({
  email: z.string().trim().email("Invalid email address"),
  status: z.enum(['active', 'inactive']).optional(),
});

// Project fields a client may set; ownership comes from the session.
export const projectRequestSchema = insertProjectSchema.omit({ userId: true });

// Emergency POs a user may raise per week when no personal limit is set.
export const DEFAULT_EMERGENCY_LIMIT = 3;

// Optional list of company ids sent with a user create/update form.
export const userCompanyIdsSchema = z.array(z.number().int().positive()).max(100).optional();

export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(200);

// Fields an admin may set on a user account. Ids, login timestamps and the
// password hash are server-controlled.
export const userWriteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email address").max(255),
  firstName: z.string().trim().max(100).nullable().optional(),
  lastName: z.string().trim().max(100).nullable().optional(),
  role: z.enum(USER_ROLES),
  isActive: z.boolean().optional(),
  emergencyLimit: z.coerce.number().int().min(0).max(100).optional(),
  companyIds: userCompanyIdsSchema,
});

// Note: Automatic change tracking disabled - only manual system updates should appear in changelog
// Business operations (creating requisitions, suppliers, etc) should not be tracked

// Utility function for date formatting
export function formatDate(date: Date | string): string {
  // A bare 'YYYY-MM-DD' is a calendar date; new Date() would read it as UTC midnight.
  const dateOnly = typeof date === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) : null;
  const d = dateOnly ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])) : new Date(date);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit', 
    year: 'numeric'
  });
}

// Helper function to safely get client IP from Express's trusted proxy mechanism
// With trust proxy configured, req.ip is already validated and safe to use
export function getClientIp(req: Request): string {
  // Express's req.ip respects trust proxy settings and validates X-Forwarded-For
  // Only returns IPs from trusted proxies, preventing client IP spoofing
  return req.ip || 'unknown';
}

// Generate WCS Excel export for purchase orders
export async function generateWCSExport(purchaseOrderData: any): Promise<Buffer> {
  // Loaded on first use: the library is large and most requests never export a spreadsheet.
  const XLSX = await import("xlsx");
  // Extract data from the purchase order object
  const { poNumber, requisition, project, supplier, depot, items, requestedBy } = purchaseOrderData;
  
  // Add header row
  const headerRow = [
    'PO NUMBER',
    'Item Description', 
    'Supplier Name',
    'Requisition Number',
    'Requested By',
    'Requested Date',
    'Delivery Date',
    'Space',
    'Quantity',
    'Unit',
    'Unit Price'
  ];
  
  // Prepare the data rows in WCS format - each item gets its own row with all columns
  const dataRows = items.map((item: any) => [
    poNumber || '', // PO NUMBER
    item.description || '', // Item Description  
    supplier?.name || '', // Supplier Name
    requisition?.requisitionNumber || '', // Requisition Number
    requestedBy ? `${requestedBy.firstName || ''} ${requestedBy.lastName || ''}`.trim() : '', // Requested By
    requisition?.requestDate ? formatDate(requisition.requestDate) : '', // Requested Date
    requisition?.deliveryDate ? formatDate(requisition.deliveryDate) : '', // Delivery Date
    '', // Space (empty column as specified)
    item.quantity || 0, // Quantity
    item.unit || '', // Unit
    parseFloat(item.unitPrice || 0).toFixed(2) // Unit Price without £ symbol
  ]);
  
  // Combine header and data rows
  const allRows = [headerRow, ...dataRows];
  
  // Create a new workbook and worksheet
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet(allRows);
  
  // Add the worksheet to the workbook
  XLSX.utils.book_append_sheet(workbook, worksheet, "WCS Export");
  
  // Write the workbook to a buffer
  const excelBuffer = XLSX.write(workbook, { 
    type: 'buffer', 
    bookType: 'xlsx' 
  });
  
  return excelBuffer;
}

// affected_roles may be stored as a JSON string, an array, or be missing/corrupt.
export function parseAffectedRoles(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // fall through to the default
    }
  }
  return ['all'];
}

// Site managers rank one above requesters, so they also get requester-targeted updates.
export function changelogTargetsRole(affectedRoles: string[], role: string): boolean {
  if (role === 'developer') return true; // developers see every release note
  return affectedRoles.includes('all') || affectedRoles.includes(role) ||
    (role === 'site_manager' && affectedRoles.includes('requester'));
}
// A new supplier gets a main depot from its own contact details and is linked
// (enabled) to every project. Used by both the create form and CSV import.
export async function createSupplierWithDefaults(data: Parameters<typeof storage.createSupplier>[0]) {
  return inTransaction(async () => {
    const supplier = await storage.createSupplier(data);
    await storage.createSupplierDepot({
      supplierId: supplier.id,
      name: `${supplier.name} - Main`,
      address: supplier.address,
      email: supplier.email,
      phone: supplier.phone || "",
      contactPerson: supplier.contactPerson || "",
      isMain: true
    });
    await storage.linkSupplierToAllProjects(supplier.id);
    return supplier;
  });
}

// Version endpoint — no auth required, used for deployment reload detection
export const DEPLOY_ID = Date.now().toString();
