-- Indexes for columns the app filters or joins on. Idempotent; also applied at boot by
-- ensureCatchUpSchema (server/ensureTables.ts), which is what updates production.
CREATE INDEX IF NOT EXISTS "idx_purchase_orders_company_status" ON "purchase_orders" ("company_id", "status");
CREATE INDEX IF NOT EXISTS "idx_purchase_order_audit_trail_po_id" ON "purchase_order_audit_trail" ("purchase_order_id");
CREATE INDEX IF NOT EXISTS "idx_requisitions_requested_by_id" ON "requisitions" ("requested_by_id");
CREATE INDEX IF NOT EXISTS "idx_emergency_pos_company_status" ON "emergency_pos" ("company_id", "status");
CREATE INDEX IF NOT EXISTS "idx_subcontractor_certifications_subcontractor_id" ON "subcontractor_certifications" ("subcontractor_id");
CREATE INDEX IF NOT EXISTS "idx_email_tracking_email_log_id" ON "email_tracking" ("email_log_id");
CREATE INDEX IF NOT EXISTS "idx_email_tracking_tracking_token" ON "email_tracking" ("tracking_token");
CREATE INDEX IF NOT EXISTS "idx_user_companies_company_id" ON "user_companies" ("company_id");
CREATE INDEX IF NOT EXISTS "idx_project_delivery_addresses_project_id" ON "project_delivery_addresses" ("project_id");
