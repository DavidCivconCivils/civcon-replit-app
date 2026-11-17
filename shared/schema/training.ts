// Training matrix: job roles, employees, certification types and certificates.
import { pgTable, text, varchar, timestamp, index, integer, serial, boolean, date } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { companies, users } from "./core";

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
  // Optional link to a login account: deactivating the user marks this employee inactive.
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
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
