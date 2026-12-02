// Requisitions, purchase orders and emergency POs.
import { pgTable, text, varchar, timestamp, jsonb, index, integer, serial, boolean, numeric, date } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";
import { users, companies, User } from "./core";
import { projects, projectDeliveryAddresses, suppliers, supplierDepots, Supplier } from "./masterData";
import { subcontractors } from "./compliance";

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
  qbVendorId: varchar("qb_vendor_id", { length: 50 }), // QuickBooks vendor chosen for this order only; wins over the supplier's link
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_requisitions_company_id").on(table.companyId),
  index("idx_requisitions_project_id").on(table.projectId),
  index("idx_requisitions_supplier_id").on(table.supplierId),
  index("idx_requisitions_status").on(table.companyId, table.status),
  index("idx_requisitions_requested_by_id").on(table.requestedById),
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
  // QuickBooks coding, set by the Financial Controller at approval
  qbAccountId: varchar("qb_account_id", { length: 50 }),
  qbClassId: varchar("qb_class_id", { length: 50 }),
  qbTaxCodeId: varchar("qb_tax_code_id", { length: 50 }),
  qbItemId: varchar("qb_item_id", { length: 50 }),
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
  // QuickBooks sync state: not_sent | sent | failed | skipped
  qbPoId: varchar("qb_po_id", { length: 50 }),
  qbSyncStatus: varchar("qb_sync_status", { length: 20 }).notNull().default("not_sent"),
  qbSyncError: text("qb_sync_error"),
  qbSyncedAt: timestamp("qb_synced_at"),
  // Set after a catch-up check: mismatch | possible_duplicate. Cleared by Finance.
  qbReview: varchar("qb_review", { length: 30 }),
  qbReviewNote: text("qb_review_note"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_purchase_orders_company_id").on(table.companyId),
  index("idx_purchase_orders_requisition_id").on(table.requisitionId),
  index("idx_purchase_orders_company_status").on(table.companyId, table.status),
]);

// Valid purchase order statuses
// pending  = "Pending PO" auto-created at Financial Controller approval, awaiting Finance
// issued   = Finance has entered the item into QuickBooks and issued the PO
// cancelled = the linked requisition was rejected/cancelled before issue (no orphan PO)
export const PO_STATUS = ["pending", "issued", "cancelled"] as const;
export type PoStatus = typeof PO_STATUS[number];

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
  qbVendorId: true, // set only through the qbVendor choice on the edit routes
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
export type PurchaseOrder = typeof purchaseOrders.$inferSelect;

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
  index("idx_purchase_order_audit_trail_po_id").on(table.purchaseOrderId),
]);

export const insertPurchaseOrderAuditTrailSchema = createInsertSchema(purchaseOrderAuditTrail).omit({
  companyId: true,
  id: true,
  timestamp: true,
});

export type PurchaseOrderAuditTrail = typeof purchaseOrderAuditTrail.$inferSelect;
export type InsertPurchaseOrderAuditTrail = z.infer<typeof insertPurchaseOrderAuditTrailSchema>;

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
  index("idx_emergency_pos_company_status").on(table.companyId, table.status),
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
