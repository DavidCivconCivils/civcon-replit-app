// Subcontractors, fleet vehicles and insurance documents.
import { pgTable, text, varchar, timestamp, jsonb, index, integer, serial, date, unique, boolean, doublePrecision } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users, companies } from "./core";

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
}, (table) => [
  index("idx_subcontractor_certifications_subcontractor_id").on(table.subcontractorId),
]);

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

// Vehicles table for Fleet Management
export const vehicles = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  registration: varchar("registration", { length: 20 }).notNull(),
  make: varchar("make", { length: 100 }).notNull(),
  model: varchar("model", { length: 100 }).notNull(),
  driver: varchar("driver", { length: 255 }),
  // Optional link to the driver's login account (the free-text name above stays as the display fallback).
  driverUserId: varchar("driver_user_id").references(() => users.id, { onDelete: "set null" }),
  motDate: date("mot_date"),
  taxDate: date("tax_date"),
  serviceDate: date("service_date"),
  insuranceDate: date("insurance_date"),
  status: varchar("status", { length: 50 }).default("active").notNull(),
  notes: text("notes"),
  fuelType: varchar("fuel_type", { length: 50 }),
  engineSize: varchar("engine_size", { length: 20 }),
  colour: varchar("colour", { length: 50 }),
  hasChapter8: boolean("has_chapter8").default(false).notNull(), // Chapter 8 rear markings fitted
  hasBeacons: boolean("has_beacons").default(false).notNull(), // Amber beacons fitted
  motData: jsonb("mot_data"), // Full MOT history from DVSA API
  motDataFetchedAt: timestamp("mot_data_fetched_at"), // When MOT data was last fetched from DVSA
  // RAM Tracking telematics, written only by the sync (server/ramTracking.ts), never by clients.
  ramVehicleId: integer("ram_vehicle_id"),
  odometerMiles: integer("odometer_miles"),
  odometerUpdatedAt: timestamp("odometer_updated_at"),
  lastLat: doublePrecision("last_lat"),
  lastLng: doublePrecision("last_lng"),
  lastAddress: text("last_address"),
  lastSeenAt: timestamp("last_seen_at"),
  lastEvent: varchar("last_event", { length: 50 }),
  trackedDriver: varchar("tracked_driver", { length: 255 }),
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
