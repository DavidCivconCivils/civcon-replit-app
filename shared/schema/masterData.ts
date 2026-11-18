// Projects, suppliers, depots, catalogue items and their audit trail.
import { pgTable, text, varchar, timestamp, index, integer, serial, boolean, numeric, date, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";
import { users, companies, User } from "./core";
import { requisitions } from "./procurement";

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
  qbCustomerId: varchar("qb_customer_id", { length: 50 }), // QuickBooks Customer/Project Id, sent on PO lines
  userId: varchar("user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  unique("projects_company_contract_number_unique").on(table.companyId, table.contractNumber),
  index("idx_projects_company_id").on(table.companyId),
]);

// Project statuses that block new requisitions and purchase orders. A completed
// project must be reopened (set back to Active) before anything can be ordered
// against it; "on hold" is deliberately still orderable.
export const ORDERING_BLOCKED_PROJECT_STATUSES: string[] = ['completed'];

export function isProjectClosedForOrdering(status?: string | null): boolean {
  if (!status) return false;
  return ORDERING_BLOCKED_PROJECT_STATUSES.includes(status.toLowerCase().trim());
}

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
}, (table) => [
  index("idx_project_delivery_addresses_project_id").on(table.projectId),
]);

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
  qbVendorId: varchar("qb_vendor_id", { length: 50 }), // Linked QuickBooks vendor, needed to send POs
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

// Supplier Items
export const insertSupplierItemSchema = createInsertSchema(supplierItems).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSupplierItem = z.infer<typeof insertSupplierItemSchema>;
export type SupplierItem = typeof supplierItems.$inferSelect;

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
