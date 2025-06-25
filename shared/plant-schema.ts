
import { pgTable, text, uuid, decimal, integer, timestamp, pgEnum } from 'drizzle-orm/pg-core';
import { createInsertSchema, createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

// Plant equipment status enum
export const plantStatusEnum = pgEnum('plant_status', [
  'on-hire',
  'available', 
  'maintenance',
  'off-hire-pending',
  'storage'
]);

// Plant equipment types enum
export const plantTypeEnum = pgEnum('plant_type', [
  'excavator',
  'telehandler',
  'crane',
  'generator',
  'compressor',
  'dumper',
  'roller',
  'other'
]);

// Main plant equipment table
export const plantEquipment = pgTable('plant_equipment', {
  id: uuid('id').primaryKey().defaultRandom(),
  plantId: text('plant_id').notNull().unique(), // User-defined ID like CAT320-001
  type: plantTypeEnum('type').notNull(),
  make: text('make').notNull(),
  model: text('model').notNull(),
  supplier: text('supplier').notNull(), // 'Owned' for company-owned equipment
  currentProjectId: uuid('current_project_id'), // FK to projects table
  currentSite: text('current_site'),
  status: plantStatusEnum('status').notNull().default('available'),
  hiredOn: timestamp('hired_on'),
  expectedOffHire: timestamp('expected_off_hire'),
  dailyRate: decimal('daily_rate', { precision: 10, scale: 2 }).notNull(),
  currentProjectCost: decimal('current_project_cost', { precision: 12, scale: 2 }).default('0'),
  nextServiceDue: timestamp('next_service_due'),
  engineHours: integer('engine_hours'),
  gpsLocation: text('gps_location'),
  serialNumber: text('serial_number'),
  yearOfManufacture: integer('year_of_manufacture'),
  purchaseDate: timestamp('purchase_date'),
  purchasePrice: decimal('purchase_price', { precision: 12, scale: 2 }),
  insuranceExpiry: timestamp('insurance_expiry'),
  motExpiry: timestamp('mot_expiry'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// Plant movement history table
export const plantMovements = pgTable('plant_movements', {
  id: uuid('id').primaryKey().defaultRandom(),
  plantId: uuid('plant_id').notNull(),
  fromProjectId: uuid('from_project_id'),
  toProjectId: uuid('to_project_id'),
  fromSite: text('from_site'),
  toSite: text('to_site'),
  movementDate: timestamp('movement_date').notNull(),
  reason: text('reason'),
  movedById: uuid('moved_by_id').notNull(), // FK to users table
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Plant service records table
export const plantServiceRecords = pgTable('plant_service_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  plantId: uuid('plant_id').notNull(),
  serviceDate: timestamp('service_date').notNull(),
  serviceType: text('service_type').notNull(), // 'maintenance', 'repair', 'inspection'
  description: text('description'),
  cost: decimal('cost', { precision: 10, scale: 2 }),
  supplierId: uuid('supplier_id'), // FK to suppliers table
  nextServiceDue: timestamp('next_service_due'),
  engineHoursAtService: integer('engine_hours_at_service'),
  performedById: uuid('performed_by_id'), // FK to users table
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// Plant cost allocations table (for precise project cost tracking)
export const plantCostAllocations = pgTable('plant_cost_allocations', {
  id: uuid('id').primaryKey().defaultRandom(),
  plantId: uuid('plant_id').notNull(),
  projectId: uuid('project_id').notNull(),
  startDate: timestamp('start_date').notNull(),
  endDate: timestamp('end_date'),
  dailyRate: decimal('daily_rate', { precision: 10, scale: 2 }).notNull(),
  totalCost: decimal('total_cost', { precision: 12, scale: 2 }),
  isActive: integer('is_active').default(1), // 1 for active, 0 for closed
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

// Zod schemas for validation
export const insertPlantEquipmentSchema = createInsertSchema(plantEquipment, {
  plantId: z.string().min(1, 'Plant ID is required'),
  type: z.enum(['excavator', 'telehandler', 'crane', 'generator', 'compressor', 'dumper', 'roller', 'other']),
  make: z.string().min(1, 'Make is required'),
  model: z.string().min(1, 'Model is required'),
  supplier: z.string().min(1, 'Supplier is required'),
  dailyRate: z.string().refine((val) => !isNaN(Number(val)) && Number(val) >= 0, {
    message: 'Daily rate must be a positive number',
  }),
  engineHours: z.number().optional(),
  yearOfManufacture: z.number().optional(),
});

export const selectPlantEquipmentSchema = createSelectSchema(plantEquipment);

export const insertPlantMovementSchema = createInsertSchema(plantMovements, {
  plantId: z.string().uuid(),
  movementDate: z.date(),
  reason: z.string().optional(),
  movedById: z.string().uuid(),
});

export const insertPlantServiceSchema = createInsertSchema(plantServiceRecords, {
  plantId: z.string().uuid(),
  serviceDate: z.date(),
  serviceType: z.string().min(1, 'Service type is required'),
  description: z.string().optional(),
  cost: z.string().optional(),
});

// Export types
export type PlantEquipment = typeof plantEquipment.$inferSelect;
export type NewPlantEquipment = typeof plantEquipment.$inferInsert;
export type PlantMovement = typeof plantMovements.$inferSelect;
export type NewPlantMovement = typeof plantMovements.$inferInsert;
export type PlantServiceRecord = typeof plantServiceRecords.$inferSelect;
export type NewPlantServiceRecord = typeof plantServiceRecords.$inferInsert;
export type PlantCostAllocation = typeof plantCostAllocations.$inferSelect;
export type NewPlantCostAllocation = typeof plantCostAllocations.$inferInsert;
