// Email logs, the email queue, open tracking and notifications.
import { pgTable, text, varchar, timestamp, jsonb, index, integer, serial, boolean, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users, companies } from "./core";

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
}, (table) => [
  index("idx_email_tracking_email_log_id").on(table.emailLogId),
  index("idx_email_tracking_tracking_token").on(table.trackingToken),
]);

export const insertEmailTrackingSchema = createInsertSchema(emailTracking).omit({
  id: true,
  timestamp: true,
});

export type EmailTracking = typeof emailTracking.$inferSelect;
export type InsertEmailTracking = z.infer<typeof insertEmailTrackingSchema>;
