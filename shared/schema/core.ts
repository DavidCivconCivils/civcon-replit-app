// Users, companies, sessions and per-company settings.
import { pgTable, text, varchar, timestamp, jsonb, index, integer, serial, boolean, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { suppliers } from "./masterData";
import { Subcontractor } from "./compliance";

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
  emergencyLimit: integer("emergency_limit").default(10).notNull(),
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
  // Emails for this company are sent from (and replied to) this mailbox, e.g. a shared mailbox
  // the app's sign-in mailbox has "Send As" permission on. Null = the default EMAIL_FROM.
  senderEmail: varchar("sender_email", { length: 255 }),
  senderName: varchar("sender_name", { length: 255 }), // Display name; defaults to the company name
  termsUrl: varchar("terms_url", { length: 500 }), // PO terms & conditions link
  logoFile: varchar("logo_file", { length: 255 }), // File name under /public; null = text header
  isActive: boolean("is_active").default(true).notNull(),
  // Requisitions are auto-approved by whoever raises them at the Contracts Manager step.
  skipContractsApproval: boolean("skip_contracts_approval").default(false).notNull(),
  // The QuickBooks file last connected (kept after a disconnect), so a reconnect to a different
  // file is noticed, and the outcome of the last "check QuickBooks" run. Both set by the server.
  qbRealmId: varchar("qb_realm_id", { length: 50 }),
  qbLastCheck: jsonb("qb_last_check"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedByName: varchar("updated_by_name", { length: 255 }),
});

// A company's uploaded logo (PNG), printed on its PDFs. Kept in the database because the
// deployed app's file system isn't persistent. Separate from companies so lists stay small.
export const companyLogos = pgTable("company_logos", {
  companyId: integer("company_id").primaryKey().references(() => companies.id, { onDelete: 'cascade' }),
  data: text("data").notNull(), // base64 PNG
  width: integer("width").notNull(), // pixels
  height: integer("height").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
  updatedByName: varchar("updated_by_name", { length: 255 }),
});

// Which companies a user can access.
export const userCompanies = pgTable("user_companies", {
  userId: varchar("user_id").references(() => users.id, { onDelete: 'cascade' }).notNull(),
  companyId: integer("company_id").references(() => companies.id, { onDelete: 'cascade' }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.companyId] }),
  index("idx_user_companies_company_id").on(table.companyId),
]);

// Valid user roles
// site_manager ranks one above requester: same access, plus the daily expired-cards alert.
export const USER_ROLES = ["developer", "admin", "finance", "contracts_manager", "financial_controller", "project_manager", "site_manager", "requester", "compliance"] as const;
export type UserRole = typeof USER_ROLES[number];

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
export const REPORT_KEYS = ["compliance_report", "expired_cards_alert", "subcontractor_expiry"] as const;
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
  subcontractor_expiry: reportConfigSchema,
});
export type ReportSettings = z.infer<typeof updateReportSettingsSchema>;

// Defaults match the recipients that were hardcoded before this was configurable.
export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  compliance_report: { enabled: true, roles: ["admin", "finance"], extraEmails: [] },
  expired_cards_alert: { enabled: true, roles: ["project_manager", "contracts_manager", "site_manager"], extraEmails: [] },
  subcontractor_expiry: { enabled: true, roles: ["admin", "finance", "compliance"], extraEmails: [] },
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
  senderEmail: optionalEmail,
  senderName: optionalText(255),
  termsUrl: z.union([z.string().trim().url("Invalid URL").max(500), z.literal("")]).optional().nullable().transform(v => v ? v : null),
  isActive: z.boolean().optional(),
  skipContractsApproval: z.boolean().optional(),
});
// Code is fixed after creation: it is baked into existing REQ/PO/EPO numbers.
export const updateCompanySchema = insertCompanySchema.omit({ code: true }).partial();

export type Company = typeof companies.$inferSelect;
export type InsertCompany = z.infer<typeof insertCompanySchema>;
export type UpdateCompany = z.infer<typeof updateCompanySchema>;
export type UserCompany = typeof userCompanies.$inferSelect;
// What the client is told about a company the user can access.
export type CompanySummary = Pick<Company, "id" | "name" | "code" | "isActive">;
