import {
  pgTable,
  text,
  varchar,
  timestamp,
  jsonb,
  index,
  integer,
  serial,
  boolean,
  numeric,
  date,
  foreignKey,
  primaryKey,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const users = pgTable("users", {
  id: varchar("id").primaryKey().notNull(),
  email: varchar("email").notNull().unique(),
  password: varchar("password", { length: 255 }).notNull(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: varchar("role", { length: 50 }).default("requester").notNull(),
  emergencyLimit: integer("emergency_limit").default(3).notNull(),
  lastLoginAt: timestamp("last_login_at"),
  lastSeenAt: timestamp("last_seen_at"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Companies (tenants). Users are shared; everything else belongs to one company.
export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull().unique(), // Display/legal name, used on PDFs and emails
  code: varchar("code", { length: 10 }).notNull().unique(), // Short code, e.g. "CCE" — used in EPO numbers
  numberPrefix: varchar("number_prefix", { length: 20 }).notNull().default(""), // Prefix for REQ/PO numbers ("" keeps the legacy format)
  address: text("address"),
  phone: varchar("phone", { length: 50 }),
  email: varchar("email", { length: 255 }), // General contact email shown on PDFs
  accountsEmail: varchar("accounts_email", { length: 255 }), // Where suppliers send invoices
  procurementEmail: varchar("procurement_email", { length: 255 }), // CC'd on supplier emails
  complianceEmail: varchar("compliance_email", { length: 255 }), // Subcontractor compliance requests
  termsUrl: varchar("terms_url", { length: 500 }), // PO terms & conditions link
  logoFile: varchar("logo_file", { length: 255 }), // File name under /public; null = text header
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Which companies a user can access.
export const userCompanies = pgTable("user_companies", {
  userId: varchar("user_id").references(() => users.id, { onDelete: 'cascade' }).notNull(),
  companyId: integer("company_id").references(() => companies.id, { onDelete: 'cascade' }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.companyId] }),
]);

// Projects table
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  contractNumber: varchar("contract_number", { length: 50 }).notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  status: varchar("status", { length: 50 }).notNull().default("active"),
  address: text("address"),
  what3words: varchar("what3words", { length: 255 }),
  siteContactName: varchar("site_contact_name", { length: 255 }), // Site contact person name
  siteContactPhone: varchar("site_contact_phone", { length: 50 }), // Site contact phone number
  qbprojref: varchar("qbprojref", { length: 100 }), // QuickBooks Project Reference for export
  userId: varchar("user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  unique("projects_company_contract_number_unique").on(table.companyId, table.contractNumber),
  index("idx_projects_company_id").on(table.companyId),
]);

// Project Delivery Addresses table
export const projectDeliveryAddresses = pgTable("project_delivery_addresses", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id, { onDelete: 'cascade' }).notNull(),
  name: varchar("name", { length: 255 }).notNull(), // e.g., "Phase 1", "Phase 2", "Site Office", "Collection"
  description: text("description"), // Additional description of the location/phase
  address: text("address"), // Can be null for collection option
  what3words: varchar("what3words", { length: 255 }), // What3Words coordinates
  siteContactName: varchar("site_contact_name", { length: 255 }), // Site contact person name
  siteContactPhone: varchar("site_contact_phone", { length: 50 }), // Site contact phone number
  siteContactEmail: varchar("site_contact_email", { length: 255 }), // Site contact email
  deliveryInstructions: text("delivery_instructions"), // Specific delivery instructions for this location
  isCollection: boolean("is_collection").default(false).notNull(), // True if this is a collection option
  isDefault: boolean("is_default").default(false).notNull(), // One address can be marked as default
  isActive: boolean("is_active").default(true).notNull(), // Allow deactivating phases without deleting
  sortOrder: integer("sort_order").default(0).notNull(), // For ordering phases (1, 2, 3, etc.)
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Suppliers table
export const suppliers = pgTable("suppliers", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  address: text("address").notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }),
  contactPerson: varchar("contact_person", { length: 255 }),
  accountNumber: varchar("account_number", { length: 100 }), // Our account number with this supplier
  categories: text("categories").array(), // Supplier capabilities/categories like Materials, PPE, Waste Mgmt
  status: varchar("status", { length: 20 }).default("active").notNull(), // active, inactive, pending
  userId: varchar("user_id").references(() => users.id),
  createdBy: varchar("created_by").references(() => users.id), // User who created this supplier
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_suppliers_company_id").on(table.companyId),
]);

// Supplier Depots table
export const supplierDepots = pgTable("supplier_depots", {
  id: serial("id").primaryKey(),
  supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: 'cascade' }).notNull(),
  name: varchar("name", { length: 255 }).notNull(), // e.g., "Depot A", "Depot B", "Main Branch"
  address: text("address").notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }),
  contactPerson: varchar("contact_person", { length: 255 }),
  isMain: boolean("is_main").default(false).notNull(), // One depot can be marked as main
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_supplier_depots_supplier_id").on(table.supplierId),
]);

// Requisitions table
export const requisitions = pgTable("requisitions", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  requisitionNumber: varchar("requisition_number", { length: 50 }).notNull().unique(),
  projectId: integer("project_id").references(() => projects.id).notNull(),
  supplierId: integer("supplier_id").references(() => suppliers.id),
  subcontractorId: integer("subcontractor_id").references(() => subcontractors.id),
  supplierDepotId: integer("supplier_depot_id").references(() => supplierDepots.id), // Optional depot selection
  projectDeliveryAddressId: integer("project_delivery_address_id").references(() => projectDeliveryAddresses.id), // Selected project delivery address
  requestedById: varchar("requested_by_id").references(() => users.id, { onDelete: 'set null' }),
  requestedByName: varchar("requested_by_name", { length: 255 }), // Stored name for historical purposes
  requestDate: date("request_date").notNull(),
  deliveryDate: date("delivery_date").notNull(),
  deliveryMethod: varchar("delivery_method", { length: 20 }).notNull().default("delivered"),
  deliveryAddress: text("delivery_address").notNull(),
  deliveryInstructions: text("delivery_instructions"),
  status: varchar("status", { length: 50 }).notNull().default("pending"), // pending, contracts_approved, financial_controller_approved, approved, rejected, cancelled
  contractsApprovedById: varchar("contracts_approved_by_id").references(() => users.id, { onDelete: 'set null' }), // Contracts manager who approved
  contractsApprovedByName: varchar("contracts_approved_by_name", { length: 255 }), // Stored name for historical purposes
  contractsApprovedAt: timestamp("contracts_approved_at"), // When contracts manager approved
  financialControllerApprovedById: varchar("financial_controller_approved_by_id").references(() => users.id, { onDelete: 'set null' }), // Financial controller who approved
  financialControllerApprovedByName: varchar("financial_controller_approved_by_name", { length: 255 }), // Stored name for historical purposes
  financialControllerApprovedAt: timestamp("financial_controller_approved_at"), // When financial controller approved
  financialControllerNote: text("financial_controller_note"), // Allocation note for the finance team
  rejectionReason: text("rejection_reason"),
  worksType: varchar("works_type", { length: 20 }), // 'normal_works' | 'ce' — internal classification only, never shown on PDFs
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_requisitions_company_id").on(table.companyId),
  index("idx_requisitions_project_id").on(table.projectId),
  index("idx_requisitions_supplier_id").on(table.supplierId),
  index("idx_requisitions_status").on(table.companyId, table.status),
]);

// Requisition items table
export const requisitionItems = pgTable("requisition_items", {
  id: serial("id").primaryKey(),
  requisitionId: integer("requisition_id").references(() => requisitions.id).notNull(),
  description: text("description").notNull(),
  quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
  unit: varchar("unit", { length: 50 }).notNull(),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
  totalPrice: numeric("total_price", { precision: 12, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_requisition_items_requisition_id").on(table.requisitionId),
]);

// Purchase Orders table
export const purchaseOrders = pgTable("purchase_orders", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  poNumber: varchar("po_number", { length: 50 }).notNull().unique(),
  requisitionId: integer("requisition_id").references(() => requisitions.id).notNull(),
  approvedById: varchar("approved_by_id").references(() => users.id, { onDelete: 'set null' }),
  approvedByName: varchar("approved_by_name", { length: 255 }), // Stored name for historical purposes
  financialControllerNote: text("financial_controller_note"), // Snapshot of the FC allocation note, copied at PO creation
  issueDate: date("issue_date"), // Nullable until the PO is issued by Finance
  orderNumber: varchar("order_number", { length: 50 }), // Supplier's order number
  status: varchar("status", { length: 50 }).notNull().default("pending"), // pending (awaiting Finance), issued, cancelled
  issuedById: varchar("issued_by_id").references(() => users.id, { onDelete: 'set null' }), // Finance user who issued the PO
  issuedByName: varchar("issued_by_name", { length: 255 }), // Stored name for historical purposes
  issuedAt: timestamp("issued_at"), // When Finance issued the PO
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_purchase_orders_company_id").on(table.companyId),
  index("idx_purchase_orders_requisition_id").on(table.requisitionId),
]);

// Supplier Items table
export const supplierItems = pgTable("supplier_items", {
  id: serial("id").primaryKey(),
  supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: 'cascade' }).notNull(),
  itemName: varchar("item_name", { length: 255 }).notNull(),
  description: text("description"),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
  unit: varchar("unit", { length: 50 }).notNull(), // e.g., each, meter, kg, etc.
  keywords: text("keywords"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_supplier_items_supplier_id").on(table.supplierId),
]);

// Email logs table (enhanced for comprehensive logging)
export const emailLogs = pgTable("email_logs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id),
  userId: varchar("user_id").references(() => users.id), // Made optional for backward compatibility
  to: varchar("to", { length: 255 }).notNull(),
  cc: varchar("cc", { length: 500 }),
  bcc: varchar("bcc", { length: 500 }),
  subject: varchar("subject", { length: 500 }).notNull(),
  emailType: varchar("email_type", { length: 50 }).notNull(), // 'requisition', 'purchase_order', 'subcontractor', etc.
  relatedId: integer("related_id"), // ID of requisition, PO, etc. (legacy field)
  entityId: integer("entity_id"), // New field for entity ID (replaces relatedId)
  status: varchar("status", { length: 20 }).notNull().default("sent"), // 'sent', 'failed'
  messageId: varchar("message_id", { length: 255 }), // Email provider message ID
  errorMessage: text("error_message"),
  trackingToken: varchar("tracking_token", { length: 100 }), // Direct token for tracking without fake events - removed unique constraint temporarily
  text: text("text"), // Plain-text body retained for audit (survives queue cleanup)
  html: text("html"), // HTML body retained for audit (survives queue cleanup)
  sentAt: timestamp("sent_at").defaultNow(),
  sentBy: varchar("sent_by").references(() => users.id), // Who sent the email
  queueId: integer("queue_id").references(() => emailQueue.id), // Link to queue record if applicable
}, (table) => [
  index("idx_email_logs_company_id").on(table.companyId),
  index("idx_email_logs_tracking_token").on(table.trackingToken),
  index("idx_email_logs_entity").on(table.emailType, table.entityId),
]);

// QuickBooks integration tables
export const quickbooksTokens = pgTable("quickbooks_tokens", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token").notNull(),
  realmId: varchar("realm_id", { length: 255 }).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_quickbooks_tokens_company_id").on(table.companyId),
]);

export const quickbooksSync = pgTable("quickbooks_sync", {
  id: serial("id").primaryKey(),
  entityType: varchar("entity_type", { length: 50 }).notNull(), // 'supplier', 'purchase_order', 'requisition'
  entityId: integer("entity_id").notNull(), // ID from our system
  qbId: varchar("qb_id", { length: 255 }).notNull(), // QuickBooks ID
  lastSynced: timestamp("last_synced").defaultNow(),
  syncStatus: varchar("sync_status", { length: 20 }).notNull().default("synced"), // 'synced', 'error', 'pending'
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Notifications table
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  userId: text("user_id").notNull().references(() => users.id),
  type: varchar("type", { length: 50 }).notNull(), // 'requisition_approval', 'purchase_order_assigned', 'status_change', etc.
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  entityType: varchar("entity_type", { length: 50 }), // 'requisition', 'purchase_order', 'project'
  entityId: integer("entity_id"),
  actionUrl: varchar("action_url", { length: 500 }), // URL to navigate to when clicked
  isRead: boolean("is_read").default(false),
  priority: varchar("priority", { length: 20 }).default("normal"), // 'low', 'normal', 'high', 'urgent'
  createdAt: timestamp("created_at").defaultNow(),
  readAt: timestamp("read_at"),
}, (table) => [
  index("idx_notifications_company_id").on(table.companyId),
  index("idx_notifications_user_unread").on(table.userId, table.isRead),
]);

// Subcontractors table
export const subcontractors = pgTable("subcontractors", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  contactPerson: varchar("contact_person", { length: 255 }),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  address: text("address"),
  // Public Liability Insurance (Required)
  publicLiabilityPolicyNumber: varchar("public_liability_policy_number", { length: 255 }).notNull(),
  publicLiabilityExpiryDate: timestamp("public_liability_expiry_date").notNull(),
  publicLiabilityCoverAmount: varchar("public_liability_cover_amount", { length: 100 }), // e.g., "£2,000,000"
  // Employer Liability Insurance (Required)
  employerLiabilityPolicyNumber: varchar("employer_liability_policy_number", { length: 255 }).notNull(),
  employerLiabilityExpiryDate: timestamp("employer_liability_expiry_date").notNull(),
  employerLiabilityCoverAmount: varchar("employer_liability_cover_amount", { length: 100 }), // e.g., "£10,000,000"
  status: varchar("status", { length: 20 }).default("active").notNull(), // active, inactive
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_subcontractors_company_id").on(table.companyId),
]);

// Subcontractor certifications table
export const subcontractorCertifications = pgTable("subcontractor_certifications", {
  id: serial("id").primaryKey(),
  subcontractorId: integer("subcontractor_id").notNull().references(() => subcontractors.id, { onDelete: "cascade" }),
  certificationName: varchar("certification_name", { length: 255 }).notNull(),
  certificationId: varchar("certification_id", { length: 255 }).notNull(),
  expiryDate: timestamp("expiry_date").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Project preferred suppliers table
export const projectPreferredSuppliers = pgTable("project_preferred_suppliers", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  supplierId: integer("supplier_id").notNull().references(() => suppliers.id, { onDelete: "cascade" }),
  isEnabled: boolean("is_enabled").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_project_preferred_suppliers_project_supplier").on(table.projectId, table.supplierId),
]);

// Valid user roles
// site_manager ranks one above requester: same access, plus the daily expired-cards alert.
export const USER_ROLES = ["admin", "finance", "contracts_manager", "financial_controller", "project_manager", "site_manager", "requester", "compliance"] as const;
export type UserRole = typeof USER_ROLES[number];

// Valid purchase order statuses
// pending  = "Pending PO" auto-created at Financial Controller approval, awaiting Finance
// issued   = Finance has entered the item into QuickBooks and issued the PO
// cancelled = the linked requisition was rejected/cancelled before issue (no orphan PO)
export const PO_STATUS = ["pending", "issued", "cancelled"] as const;
export type PoStatus = typeof PO_STATUS[number];

// Types and Schemas

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  password: z.string().min(8, "Password must be at least 8 characters"),
  email: z.string().email("Invalid email format"),
  role: z.enum(USER_ROLES).optional(),
});

export type UpsertUser = typeof users.$inferInsert;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const insertProjectSchema = createInsertSchema(projects).omit({
  companyId: true,
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projects.$inferSelect;

// Project Delivery Addresses schema
export const insertProjectDeliveryAddressSchema = createInsertSchema(projectDeliveryAddresses).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertProjectDeliveryAddress = z.infer<typeof insertProjectDeliveryAddressSchema>;
export type ProjectDeliveryAddress = typeof projectDeliveryAddresses.$inferSelect;

export const insertSupplierSchema = createInsertSchema(suppliers).omit({
  companyId: true,
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  phone: z.string().optional(),
  categories: z.array(z.string()).optional().nullable(),
});
export type InsertSupplier = z.infer<typeof insertSupplierSchema>;
export type Supplier = typeof suppliers.$inferSelect;

export const insertProjectPreferredSuppliersSchema = createInsertSchema(projectPreferredSuppliers).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertProjectPreferredSuppliers = z.infer<typeof insertProjectPreferredSuppliersSchema>;
export type ProjectPreferredSuppliers = typeof projectPreferredSuppliers.$inferSelect;

// Base schema without refinement - can be extended in forms
export const requisitionItemBaseSchema = createInsertSchema(requisitionItems).omit({
  id: true,
  requisitionId: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  description: z.string().min(1, "Description is required"),
  quantity: z.coerce.number().positive("Quantity must be positive"),
  unitPrice: z.coerce.number().min(0, "Unit price must be 0 or greater"), // Allow free items (£0.00)
  totalPrice: z.coerce.number().nonnegative("Total price must be non-negative"),
});

// Refined schema for API validation
export const insertRequisitionItemSchema = requisitionItemBaseSchema.refine((data) => {
  const calculatedTotal = Number((data.quantity * data.unitPrice).toFixed(2));
  const providedTotal = Number(Number(data.totalPrice).toFixed(2));
  return Math.abs(calculatedTotal - providedTotal) < 0.01; // Allow 1 penny rounding difference
}, {
  message: "Total price must equal quantity × unit price",
  path: ["totalPrice"],
});
export type InsertRequisitionItem = z.infer<typeof insertRequisitionItemSchema>;
export type RequisitionItem = typeof requisitionItems.$inferSelect;

export const insertRequisitionSchema = createInsertSchema(requisitions).omit({
  companyId: true,
  id: true,
  requisitionNumber: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertRequisition = z.infer<typeof insertRequisitionSchema>;
export type Requisition = typeof requisitions.$inferSelect;

// Workflow fields only the server may set: status and approvals move through
// PUT /api/requisitions/:id/status, the requester comes from the session, and
// the total is always the sum of the item lines.
const requisitionServerFields = {
  status: true,
  contractsApprovedById: true,
  contractsApprovedByName: true,
  contractsApprovedAt: true,
  financialControllerApprovedById: true,
  financialControllerApprovedByName: true,
  financialControllerApprovedAt: true,
  financialControllerNote: true,
  rejectionReason: true,
  requestedById: true,
  requestedByName: true,
  totalAmount: true,
} as const;

// What a client may send when creating or editing a requisition.
export const requisitionRequestSchema = insertRequisitionSchema.omit(requisitionServerFields).extend({
  worksType: z.enum(["normal_works", "ce"]).nullable().optional(),
  items: z.array(insertRequisitionItemSchema).min(1, "At least one item is required"),
});

// Sum of item line totals, computed in whole pence to avoid float drift.
export function sumItemTotals(items: { totalPrice: number | string }[]): string {
  const pence = items.reduce((acc, item) => acc + Math.round(Number(item.totalPrice) * 100), 0);
  return (pence / 100).toFixed(2);
}

export const insertPurchaseOrderSchema = createInsertSchema(purchaseOrders).omit({
  companyId: true,
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertPurchaseOrder = z.infer<typeof insertPurchaseOrderSchema>;

// Fields a client may change on an existing purchase order. Status, number and
// issuer details only change through the issue / cancel workflow.
export const purchaseOrderEditSchema = z.object({
  orderNumber: z.string().max(50).nullable().optional(),
  financialControllerNote: z.string().nullable().optional(),
});
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;

// Supplier Items
export const insertSupplierItemSchema = createInsertSchema(supplierItems).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSupplierItem = z.infer<typeof insertSupplierItemSchema>;
export type SupplierItem = typeof supplierItems.$inferSelect;

// Email Logs
export const insertEmailLogSchema = createInsertSchema(emailLogs).omit({
  companyId: true,
  id: true,
});

export type InsertEmailLog = z.infer<typeof insertEmailLogSchema>;
export type EmailLog = typeof emailLogs.$inferSelect;

// Notifications
export const insertNotificationSchema = createInsertSchema(notifications).omit({
  companyId: true,
  id: true,
  createdAt: true,
  readAt: true,
});

export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notifications.$inferSelect;

// Subcontractors
export const insertSubcontractorSchema = createInsertSchema(subcontractors).omit({
  companyId: true,
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  contactPerson: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.union([z.string().email(), z.literal("")]).optional().nullable(),
  address: z.string().optional().nullable(),
  // Public Liability Insurance (Required)
  publicLiabilityPolicyNumber: z.string().min(1, "Public Liability policy number is required"),
  publicLiabilityExpiryDate: z.union([z.string(), z.date()]).transform((val) => new Date(val)),
  publicLiabilityCoverAmount: z.string().optional().nullable(),
  // Employer Liability Insurance (Required)
  employerLiabilityPolicyNumber: z.string().min(1, "Employer Liability policy number is required"),
  employerLiabilityExpiryDate: z.union([z.string(), z.date()]).transform((val) => new Date(val)),
  employerLiabilityCoverAmount: z.string().optional().nullable(),
});

export type InsertSubcontractor = z.infer<typeof insertSubcontractorSchema>;
export type Subcontractor = typeof subcontractors.$inferSelect;

// Subcontractor Certifications
export const insertSubcontractorCertificationSchema = createInsertSchema(subcontractorCertifications).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  expiryDate: z.union([z.string(), z.date()]).transform((val) => new Date(val)),
});

export type InsertSubcontractorCertification = z.infer<typeof insertSubcontractorCertificationSchema>;
export type SubcontractorCertification = typeof subcontractorCertifications.$inferSelect;

// Email queue table for background processing
export const emailQueue = pgTable("email_queue", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id),
  to: varchar("to", { length: 255 }).notNull(),
  cc: varchar("cc", { length: 500 }),
  bcc: varchar("bcc", { length: 500 }),
  subject: varchar("subject", { length: 500 }).notNull(),
  text: text("text").notNull(),
  html: text("html").notNull(),
  attachments: jsonb("attachments"), // Array of {filename: string, content: string (base64)}
  status: varchar("status", { length: 50 }).default("pending").notNull(), // pending, sent, failed
  retryCount: integer("retry_count").default(0).notNull(),
  maxRetries: integer("max_retries").default(3).notNull(),
  lastError: text("last_error"),
  scheduledAt: timestamp("scheduled_at").defaultNow().notNull(),
  sentAt: timestamp("sent_at"),
  processedAt: timestamp("processed_at"), // When the email was actually processed (sent or failed)
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  createdBy: varchar("created_by").references(() => users.id),
  emailType: varchar("email_type", { length: 100 }), // requisition, purchase_order, subcontractor, etc.
  entityId: integer("entity_id"), // ID of the related entity
  trackingToken: varchar("tracking_token", { length: 100 }), // Token embedded in pixel URL so processed emails can be tracked
}, (table) => [
  index("idx_email_queue_company_id").on(table.companyId),
  index("idx_email_queue_status_scheduled").on(table.status, table.scheduledAt),
]);

// Email Queue schema
export const insertEmailQueueSchema = createInsertSchema(emailQueue).omit({
  companyId: true,
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertEmailQueue = z.infer<typeof insertEmailQueueSchema>;
export type EmailQueue = typeof emailQueue.$inferSelect;

// Global Error Log table - captures all errors from all users
export const errorLogs = pgTable("error_logs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id), // null for errors outside any company (e.g. before sign-in)
  userId: varchar("user_id").references(() => users.id), // nullable for unauthenticated errors
  userEmail: varchar("user_email"), // for quick reference
  errorType: varchar("error_type", { length: 100 }).notNull(), // "console", "api", "server", "validation", etc.
  errorMessage: text("error_message").notNull(),
  errorStack: text("error_stack"), // full stack trace if available
  errorDetails: jsonb("error_details"), // additional error context
  url: varchar("url"), // page/endpoint where error occurred
  userAgent: text("user_agent"), // browser info for client errors
  timestamp: timestamp("timestamp").defaultNow().notNull(),
}, (table) => [
  index("idx_error_logs_company_id").on(table.companyId),
]);

export const insertErrorLogSchema = createInsertSchema(errorLogs).omit({
  id: true,
  companyId: true,
  timestamp: true,
});

export type ErrorLog = typeof errorLogs.$inferSelect;
export type InsertErrorLog = z.infer<typeof insertErrorLogSchema>;

// Supplier audit trail table
export const supplierAuditTrail = pgTable("supplier_audit_trail", {
  id: serial("id").primaryKey(),
  supplierId: integer("supplier_id").notNull().references(() => suppliers.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id),
  action: text("action").notNull(), // 'created', 'updated', 'deleted', 'merged'
  fieldChanged: text("field_changed"), // specific field that was changed
  oldValue: text("old_value"), // previous value
  newValue: text("new_value"), // new value
  changeReason: text("change_reason"), // optional reason for change
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});

export const insertSupplierAuditTrailSchema = createInsertSchema(supplierAuditTrail).omit({
  id: true,
  timestamp: true,
});

export type SupplierAuditTrail = typeof supplierAuditTrail.$inferSelect;
export type InsertSupplierAuditTrail = z.infer<typeof insertSupplierAuditTrailSchema>;

// Supplier Depot schema
export const insertSupplierDepotSchema = createInsertSchema(supplierDepots).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSupplierDepot = z.infer<typeof insertSupplierDepotSchema>;
export type SupplierDepot = typeof supplierDepots.$inferSelect;

// Relations - Define relationships between tables
import { relations } from "drizzle-orm";

export const suppliersRelations = relations(suppliers, ({ many }) => ({
  depots: many(supplierDepots),
  items: many(supplierItems),
  requisitions: many(requisitions),
}));

export const supplierDepotsRelations = relations(supplierDepots, ({ one }) => ({
  supplier: one(suppliers, {
    fields: [supplierDepots.supplierId],
    references: [suppliers.id],
  }),
}));

export const projectsRelations = relations(projects, ({ many }) => ({
  deliveryAddresses: many(projectDeliveryAddresses),
  requisitions: many(requisitions),
}));

export const projectDeliveryAddressesRelations = relations(projectDeliveryAddresses, ({ one }) => ({
  project: one(projects, {
    fields: [projectDeliveryAddresses.projectId],
    references: [projects.id],
  }),
}));

export const requisitionsRelations = relations(requisitions, ({ one, many }) => ({
  project: one(projects, {
    fields: [requisitions.projectId],
    references: [projects.id],
  }),
  supplier: one(suppliers, {
    fields: [requisitions.supplierId],
    references: [suppliers.id],
  }),
  supplierDepot: one(supplierDepots, {
    fields: [requisitions.supplierDepotId],
    references: [supplierDepots.id],
  }),
  requestedBy: one(users, {
    fields: [requisitions.requestedById],
    references: [users.id],
  }),
  items: many(requisitionItems),
}));

// Purchase Order Audit Trail table for tracking deletions and changes
export const purchaseOrderAuditTrail = pgTable("purchase_order_audit_trail", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  purchaseOrderId: integer("purchase_order_id"), // Can be null for deleted orders
  poNumber: varchar("po_number", { length: 50 }).notNull(), // Store PO number for reference
  requisitionId: integer("requisition_id"), // Related requisition ID
  action: varchar("action", { length: 50 }).notNull(), // 'created', 'updated', 'deleted', 'status_changed'
  actionDetails: jsonb("action_details"), // Store details about the action (old/new values, reason)
  performedBy: varchar("performed_by").notNull().references(() => users.id), // User who performed the action
  performedByName: varchar("performed_by_name", { length: 255 }), // Store user name for reference
  ipAddress: varchar("ip_address", { length: 45 }),
  userAgent: text("user_agent"),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  metadata: jsonb("metadata"), // Additional context like project, supplier info
}, (table) => [
  index("idx_purchase_order_audit_trail_company_id").on(table.companyId),
]);

export const insertPurchaseOrderAuditTrailSchema = createInsertSchema(purchaseOrderAuditTrail).omit({
  companyId: true,
  id: true,
  timestamp: true,
});

export type PurchaseOrderAuditTrail = typeof purchaseOrderAuditTrail.$inferSelect;
export type InsertPurchaseOrderAuditTrail = z.infer<typeof insertPurchaseOrderAuditTrailSchema>;

// Change log table for system updates and feature announcements
export const changeLogs = pgTable("change_logs", {
  id: serial("id").primaryKey(),
  version: varchar("version", { length: 50 }).notNull(), // e.g., "v2.1.0", "2025.01.15"
  type: varchar("type", { length: 50 }).notNull(), // 'feature', 'improvement', 'bugfix', 'security'
  title: varchar("title", { length: 255 }).notNull(), // Brief title of the change
  description: text("description").notNull(), // Detailed explanation of the change
  howToUse: text("how_to_use"), // Instructions on how to use new features
  impact: varchar("impact", { length: 50 }).default("low").notNull(), // 'low', 'medium', 'high'
  affectedRoles: jsonb("affected_roles").default('["admin", "finance"]'), // Which user roles are affected
  isVisible: boolean("is_visible").default(true).notNull(), // Whether to show in change log
  status: varchar("status", { length: 50 }).default("released").notNull(), // 'pending', 'released'
  releaseDate: date("release_date").notNull(),
  createdBy: varchar("created_by").references(() => users.id).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// User change log read status to track what users have seen
export const userChangeLogReads = pgTable("user_change_log_reads", {
  userId: varchar("user_id").references(() => users.id, { onDelete: 'cascade' }).notNull(),
  changeLogId: integer("change_log_id").references(() => changeLogs.id, { onDelete: 'cascade' }).notNull(),
  readAt: timestamp("read_at").defaultNow(),
}, (table) => [
  // Ensure each user can only mark a change log as read once
  primaryKey({ columns: [table.userId, table.changeLogId] })
]);

// Change Log schemas
export const insertChangeLogSchema = createInsertSchema(changeLogs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  releaseDate: z.union([z.string(), z.date()]).transform((val) => new Date(val)),
  affectedRoles: z.array(z.string()).default(["admin", "finance", "operations", "requester"]),
});

export const insertUserChangeLogReadSchema = createInsertSchema(userChangeLogReads).omit({
  readAt: true,
});

// Email tracking for read receipts and engagement metrics
export const emailTracking = pgTable("email_tracking", {
  id: serial("id").primaryKey(),
  emailLogId: integer("email_log_id").references(() => emailLogs.id, { onDelete: 'cascade' }).notNull(),
  trackingToken: varchar("tracking_token", { length: 100 }).notNull(), // Token for this email (allows multiple events)
  eventType: varchar("event_type", { length: 50 }).notNull(), // 'opened', 'pdf_downloaded'
  entityType: varchar("entity_type", { length: 50 }).notNull(), // 'requisition', 'purchase_order' 
  entityId: integer("entity_id").notNull(), // ID of the related entity
  recipientEmail: varchar("recipient_email", { length: 255 }).notNull(),
  userAgent: text("user_agent"), // Browser/client info
  ipAddress: varchar("ip_address", { length: 45 }), // IPv4/IPv6 address
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});

export const insertEmailTrackingSchema = createInsertSchema(emailTracking).omit({
  id: true,
  timestamp: true,
});

export type EmailTracking = typeof emailTracking.$inferSelect;
export type InsertEmailTracking = z.infer<typeof insertEmailTrackingSchema>;

export type ChangeLog = typeof changeLogs.$inferSelect;
export type InsertChangeLog = z.infer<typeof insertChangeLogSchema>;
export type UserChangeLogRead = typeof userChangeLogReads.$inferSelect;
export type InsertUserChangeLogRead = z.infer<typeof insertUserChangeLogReadSchema>;

export const jobRoles = pgTable("job_roles", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull().unique(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const employees = pgTable("employees", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  firstName: varchar("first_name", { length: 255 }).notNull(),
  lastName: varchar("last_name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  jobRoleId: integer("job_role_id").references(() => jobRoles.id).notNull(),
  department: varchar("department", { length: 100 }),
  startDate: date("start_date"),
  status: varchar("status", { length: 20 }).default("active").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_employees_company_id").on(table.companyId),
]);

export const certificationTypes = pgTable("certification_types", {
  id: serial("id").primaryKey(),
  scheme: varchar("scheme", { length: 100 }),
  category: varchar("category", { length: 255 }),
  variant: varchar("variant", { length: 255 }),
  name: varchar("name", { length: 500 }).notNull(),
  description: text("description"),
  validityPeriodMonths: integer("validity_period_months"),
  isRequired: boolean("is_required").default(false).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const employeeCertifications = pgTable("employee_certifications", {
  id: serial("id").primaryKey(),
  employeeId: integer("employee_id").references(() => employees.id, { onDelete: 'cascade' }).notNull(),
  certificationTypeId: integer("certification_type_id").references(() => certificationTypes.id, { onDelete: 'cascade' }).notNull(),
  certificateNumber: varchar("certificate_number", { length: 100 }),
  issueDate: date("issue_date").notNull(),
  expiryDate: date("expiry_date").notNull(),
  status: varchar("status", { length: 20 }).default("valid").notNull(),
  documentUrl: varchar("document_url", { length: 500 }),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_employee_certifications_employee_type").on(table.employeeId, table.certificationTypeId),
]);

// Emergency POs table - for bypassed breakdown orders
export const emergencyPos = pgTable("emergency_pos", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  epoNumber: varchar("epo_number", { length: 50 }).notNull().unique(),
  projectId: integer("project_id").references(() => projects.id).notNull(),
  supplierId: integer("supplier_id").references(() => suppliers.id).notNull(),
  supplierDepotId: integer("supplier_depot_id").references(() => supplierDepots.id),
  createdById: varchar("created_by_id").references(() => users.id, { onDelete: 'set null' }),
  createdByName: varchar("created_by_name", { length: 255 }),
  plantAsset: varchar("plant_asset", { length: 255 }).notNull(),
  breakdownDescription: text("breakdown_description").notNull(),
  estimatedCost: numeric("estimated_cost", { precision: 12, scale: 2 }).notNull(),
  confirmationChecked: boolean("confirmation_checked").default(false).notNull(),
  status: varchar("status", { length: 50 }).notNull().default("issued"),
  reconciledInQuickbooks: boolean("reconciled_in_quickbooks").default(false).notNull(),
  reconciledById: varchar("reconciled_by_id").references(() => users.id, { onDelete: 'set null' }),
  reconciledByName: varchar("reconciled_by_name", { length: 255 }),
  reconciledAt: timestamp("reconciled_at"),
  supplierEmailSent: boolean("supplier_email_sent").default(false).notNull(),
  supplierEmailSentAt: timestamp("supplier_email_sent_at"),
  financeNotificationSent: boolean("finance_notification_sent").default(false).notNull(),
  financeNotificationSentAt: timestamp("finance_notification_sent_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_emergency_pos_company_id").on(table.companyId),
]);

export const insertEmergencyPoSchema = createInsertSchema(emergencyPos).omit({
  companyId: true,
  id: true,
  epoNumber: true,
  createdAt: true,
  updatedAt: true,
  supplierEmailSent: true,
  supplierEmailSentAt: true,
  financeNotificationSent: true,
  financeNotificationSentAt: true,
  reconciledInQuickbooks: true,
  reconciledById: true,
  reconciledByName: true,
  reconciledAt: true,
});

export type EmergencyPo = typeof emergencyPos.$inferSelect;
export type InsertEmergencyPo = z.infer<typeof insertEmergencyPoSchema>;

export const insertJobRoleSchema = createInsertSchema(jobRoles).omit({
  id: true,
  createdAt: true,
});

export const insertEmployeeSchema = createInsertSchema(employees).omit({
  companyId: true,
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  jobRoleId: z.number().int().positive("Please select a job role"),
});

export const insertCertificationTypeSchema = createInsertSchema(certificationTypes).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertEmployeeCertificationSchema = createInsertSchema(employeeCertifications).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type JobRole = typeof jobRoles.$inferSelect;
export type InsertJobRole = z.infer<typeof insertJobRoleSchema>;
export type Employee = typeof employees.$inferSelect;
export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type EmployeeWithDetails = Omit<Employee, 'jobRoleId' | 'createdAt' | 'updatedAt'> & {
  employeeNumber: string;
  role: string | null;
};
export type CertificationType = typeof certificationTypes.$inferSelect;
export type InsertCertificationType = z.infer<typeof insertCertificationTypeSchema>;
export type EmployeeCertification = typeof employeeCertifications.$inferSelect;
export type InsertEmployeeCertification = z.infer<typeof insertEmployeeCertificationSchema>;

// Vehicles table for Fleet Management
export const vehicles = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  registration: varchar("registration", { length: 20 }).notNull(),
  make: varchar("make", { length: 100 }).notNull(),
  model: varchar("model", { length: 100 }).notNull(),
  driver: varchar("driver", { length: 255 }),
  motDate: date("mot_date"),
  taxDate: date("tax_date"),
  serviceDate: date("service_date"),
  insuranceDate: date("insurance_date"),
  status: varchar("status", { length: 50 }).default("active").notNull(),
  notes: text("notes"),
  fuelType: varchar("fuel_type", { length: 50 }),
  engineSize: varchar("engine_size", { length: 20 }),
  colour: varchar("colour", { length: 50 }),
  motData: jsonb("mot_data"), // Full MOT history from DVSA API
  motDataFetchedAt: timestamp("mot_data_fetched_at"), // When MOT data was last fetched from DVSA
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  unique("vehicles_company_registration_unique").on(table.companyId, table.registration),
  index("idx_vehicles_company_id").on(table.companyId),
]);

export const insertVehicleSchema = createInsertSchema(vehicles).omit({
  companyId: true,
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type Vehicle = typeof vehicles.$inferSelect;
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;

// System Logs table - tracks user activity for workflow visibility
export const systemLogs = pgTable("system_logs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id),
  userId: varchar("user_id").references(() => users.id, { onDelete: 'set null' }),
  userName: varchar("user_name", { length: 255 }), // Stored for historical reference
  userEmail: varchar("user_email", { length: 255 }), // Stored for quick filtering
  action: varchar("action", { length: 100 }).notNull(), // 'login', 'logout', 'requisition_created', 'requisition_approved', 'requisition_rejected', 'po_created', 'emergency_po_created'
  entityType: varchar("entity_type", { length: 50 }), // 'requisition', 'purchase_order', 'emergency_po', 'session'
  entityId: integer("entity_id"), // ID of the related entity
  entityNumber: varchar("entity_number", { length: 100 }), // REQ-001, PO-001, EPO-001 etc.
  details: jsonb("details"), // Additional context like project name, supplier name, amount, etc.
  ipAddress: varchar("ip_address", { length: 45 }),
  userAgent: text("user_agent"),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
}, (table) => [
  index("idx_system_logs_user_id").on(table.userId),
  index("idx_system_logs_action").on(table.action),
  index("idx_system_logs_timestamp").on(table.timestamp),
  index("idx_system_logs_company_id").on(table.companyId),
]);

export const insertSystemLogSchema = createInsertSchema(systemLogs).omit({
  companyId: true,
  id: true,
  timestamp: true,
});

export type SystemLog = typeof systemLogs.$inferSelect;
export type InsertSystemLog = z.infer<typeof insertSystemLogSchema>;

// Compliance - Insurance Documents
export const insuranceDocuments = pgTable("insurance_documents", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 100 }).notNull(), // e.g. "Public Liability", "Employers Liability", "Professional Indemnity", "Plant & Equipment", "Other"
  policyNumber: varchar("policy_number", { length: 100 }),
  insurer: varchar("insurer", { length: 255 }),
  startDate: date("start_date"),
  expiryDate: date("expiry_date").notNull(),
  description: text("description"),
  documentUrl: varchar("document_url", { length: 500 }),
  addedById: varchar("added_by_id").references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_insurance_documents_company_id").on(table.companyId),
]);

export const insertInsuranceDocumentSchema = createInsertSchema(insuranceDocuments).omit({
  companyId: true,
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsuranceDocument = typeof insuranceDocuments.$inferSelect;
export type InsertInsuranceDocument = z.infer<typeof insertInsuranceDocumentSchema>;

// ── Report settings ─────────────────────────────────────────────────────────
// Generic key/value store for admin-configurable settings.
export const appSettings = pgTable("app_settings", {
  companyId: integer("company_id").references(() => companies.id, { onDelete: "cascade" }).notNull(),
  key: varchar("key", { length: 100 }).notNull(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedBy: varchar("updated_by").references(() => users.id, { onDelete: "set null" }),
}, (table) => [
  primaryKey({ columns: [table.companyId, table.key] }),
  index("idx_app_settings_company_id").on(table.companyId),
]);

export type AppSetting = typeof appSettings.$inferSelect;

// The automated report emails whose recipients can be configured in Settings.
export const REPORT_KEYS = ["compliance_report", "expired_cards_alert"] as const;
export type ReportKey = typeof REPORT_KEYS[number];

export const reportConfigSchema = z.object({
  enabled: z.boolean(),
  // Active users holding any of these roles receive the report.
  roles: z.array(z.enum(USER_ROLES)),
  // Extra addresses (people without a user account, e.g. a shared mailbox).
  extraEmails: z.array(z.string().trim().toLowerCase().email("Invalid email address")).max(50),
});
export type ReportConfig = z.infer<typeof reportConfigSchema>;

export const updateReportSettingsSchema = z.object({
  compliance_report: reportConfigSchema,
  expired_cards_alert: reportConfigSchema,
});
export type ReportSettings = z.infer<typeof updateReportSettingsSchema>;

// Defaults match the recipients that were hardcoded before this was configurable.
export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  compliance_report: { enabled: true, roles: ["admin", "finance"], extraEmails: [] },
  expired_cards_alert: { enabled: true, roles: ["project_manager", "contracts_manager", "site_manager"], extraEmails: [] },
};

// Companies
export const COMPANY_CODE_REGEX = /^[A-Z0-9]{2,10}$/;
const optionalText = (max: number) => z.string().trim().max(max).optional().nullable().transform(v => v ? v : null);
const optionalEmail = z.union([z.string().trim().toLowerCase().email("Invalid email address"), z.literal("")]).optional().nullable().transform(v => v ? v : null);

export const insertCompanySchema = z.object({
  name: z.string().trim().min(2, "Company name is required").max(255),
  code: z.string().trim().toUpperCase().regex(COMPANY_CODE_REGEX, "Code must be 2-10 letters or numbers"),
  address: optionalText(2000),
  phone: optionalText(50),
  email: optionalEmail,
  accountsEmail: optionalEmail,
  // Required: requisition/PO emails are sent to (or CC'd to) this address.
  procurementEmail: z.string().trim().toLowerCase().email("A procurement email is required"),
  complianceEmail: optionalEmail,
  termsUrl: z.union([z.string().trim().url("Invalid URL").max(500), z.literal("")]).optional().nullable().transform(v => v ? v : null),
  isActive: z.boolean().optional(),
});
// Code is fixed after creation: it is baked into existing REQ/PO/EPO numbers.
export const updateCompanySchema = insertCompanySchema.omit({ code: true }).partial();

export type Company = typeof companies.$inferSelect;
export type InsertCompany = z.infer<typeof insertCompanySchema>;
export type UpdateCompany = z.infer<typeof updateCompanySchema>;
export type UserCompany = typeof userCompanies.$inferSelect;
// What the client is told about a company the user can access.
export type CompanySummary = Pick<Company, "id" | "name" | "code" | "isActive">;
