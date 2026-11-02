// Error, system and changelog records; QuickBooks tokens; role permission overrides,
// legacy company settings and password reset tokens.
import { pgTable, text, varchar, timestamp, jsonb, index, integer, serial, boolean, date, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users, companies, User } from "./core";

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

export type ChangeLog = typeof changeLogs.$inferSelect;
export type InsertChangeLog = z.infer<typeof insertChangeLogSchema>;
export type UserChangeLogRead = typeof userChangeLogReads.$inferSelect;
export type InsertUserChangeLogRead = z.infer<typeof insertUserChangeLogReadSchema>;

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

// Administrator overrides to the default role permissions (see shared/permissions.ts).
// A row means "this role is explicitly granted / denied this permission"; no row = use the default.
export const rolePermissions = pgTable(
  "role_permissions",
  {
    role: varchar("role", { length: 50 }).notNull(),
    permission: varchar("permission", { length: 100 }).notNull(),
    granted: boolean("granted").notNull(),
    updatedAt: timestamp("updated_at").defaultNow(),
    updatedByName: varchar("updated_by_name", { length: 255 }),
  },
  (table) => [primaryKey({ columns: [table.role, table.permission] })],
);
export type RolePermission = typeof rolePermissions.$inferSelect;

// Company details printed on requisition and purchase order PDFs. Single-row table (id = 1).
export const companySettings = pgTable("company_settings", {
  id: integer("id").primaryKey().default(1),
  companyName: varchar("company_name", { length: 255 }).notNull().default("Civcon Civil Engineering Ltd"),
  registeredAddress: text("registered_address").notNull().default("113 Brigshaw Drive, Allerton Bywater, WF10 2HS"),
  phone: varchar("phone", { length: 50 }).notNull().default("0800 002 5147"),
  email: varchar("email", { length: 255 }).notNull().default("info@civconcivils.co.uk"),
  invoiceEmail: varchar("invoice_email", { length: 255 }).notNull().default("accounts.payable@civconcivils.co.uk"),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedByName: varchar("updated_by_name", { length: 255 }),
});

export const companySettingsUpdateSchema = z.object({
  companyName: z.string().trim().min(1, "Company name is required").max(255),
  registeredAddress: z.string().trim().min(1, "Registered address is required").max(500),
  phone: z.string().trim().max(50),
  email: z.string().trim().max(255).refine((v) => v === "" || /^\S+@\S+\.\S+$/.test(v), "Invalid email address"),
  invoiceEmail: z.string().trim().max(255).refine((v) => v === "" || /^\S+@\S+\.\S+$/.test(v), "Invalid email address"),
});
// Settings > Company details: a view of the active company's record (companies table).
// The legacy single-row company_settings table is only read once, by the companies migration.
export type CompanySettings = {
  id: number;
  companyName: string;
  registeredAddress: string;
  phone: string;
  email: string;
  invoiceEmail: string;
  termsUrl: string | null;
  logoFile: string | null;
  updatedAt: Date | null;
  updatedByName: string | null;
};
export type CompanySettingsUpdate = z.infer<typeof companySettingsUpdateSchema>;

// Self-service password reset — stores only a SHA-256 hash of the token, never the raw token
export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_password_reset_tokens_user_id").on(table.userId),
  index("idx_password_reset_tokens_token_hash").on(table.tokenHash),
]);

// App-wide settings that belong to no company (e.g. the "force everyone to update" switch).
export const systemSettings = pgTable("system_settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedByName: varchar("updated_by_name", { length: 255 }),
});
