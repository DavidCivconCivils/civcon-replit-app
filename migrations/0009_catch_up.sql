-- Brings any database up to the current schema (shared/schema.ts): tables and
-- columns that were only ever created by `db:push` (training matrix, fleet,
-- emergency POs, system logs, insurance documents, ...), the company_id on
-- error_logs, and indexes for the busiest lookups.
-- Generated with drizzle-kit and made idempotent: every statement is skipped
-- when its table, column, constraint or index already exists, so it is safe on
-- a fresh database, a partly migrated one and production.

CREATE TABLE IF NOT EXISTS "app_settings" (
	"company_id" integer NOT NULL,
	"key" varchar(100) NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now(),
	"updated_by" varchar,
	CONSTRAINT "app_settings_company_id_key_pk" PRIMARY KEY("company_id","key")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "certification_types" (
	"id" serial PRIMARY KEY NOT NULL,
	"scheme" varchar(100),
	"category" varchar(255),
	"variant" varchar(255),
	"name" varchar(500) NOT NULL,
	"description" text,
	"validity_period_months" integer,
	"is_required" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "companies" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"code" varchar(10) NOT NULL,
	"number_prefix" varchar(20) DEFAULT '' NOT NULL,
	"address" text,
	"phone" varchar(50),
	"email" varchar(255),
	"accounts_email" varchar(255),
	"procurement_email" varchar(255),
	"compliance_email" varchar(255),
	"terms_url" varchar(500),
	"logo_file" varchar(255),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "companies_name_unique" UNIQUE("name"),
	CONSTRAINT "companies_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "emergency_pos" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"epo_number" varchar(50) NOT NULL,
	"project_id" integer NOT NULL,
	"supplier_id" integer NOT NULL,
	"supplier_depot_id" integer,
	"created_by_id" varchar,
	"created_by_name" varchar(255),
	"plant_asset" varchar(255) NOT NULL,
	"breakdown_description" text NOT NULL,
	"estimated_cost" numeric(12, 2) NOT NULL,
	"confirmation_checked" boolean DEFAULT false NOT NULL,
	"status" varchar(50) DEFAULT 'issued' NOT NULL,
	"reconciled_in_quickbooks" boolean DEFAULT false NOT NULL,
	"reconciled_by_id" varchar,
	"reconciled_by_name" varchar(255),
	"reconciled_at" timestamp,
	"supplier_email_sent" boolean DEFAULT false NOT NULL,
	"supplier_email_sent_at" timestamp,
	"finance_notification_sent" boolean DEFAULT false NOT NULL,
	"finance_notification_sent_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "emergency_pos_epo_number_unique" UNIQUE("epo_number")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "employee_certifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"certification_type_id" integer NOT NULL,
	"certificate_number" varchar(100),
	"issue_date" date NOT NULL,
	"expiry_date" date NOT NULL,
	"status" varchar(20) DEFAULT 'valid' NOT NULL,
	"document_url" varchar(500),
	"notes" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "employees" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"first_name" varchar(255) NOT NULL,
	"last_name" varchar(255) NOT NULL,
	"email" varchar(255),
	"phone" varchar(50),
	"job_role_id" integer NOT NULL,
	"department" varchar(100),
	"start_date" date,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "insurance_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" varchar(255) NOT NULL,
	"type" varchar(100) NOT NULL,
	"policy_number" varchar(100),
	"insurer" varchar(255),
	"start_date" date,
	"expiry_date" date NOT NULL,
	"description" text,
	"document_url" varchar(500),
	"added_by_id" varchar,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "job_roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "job_roles_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "system_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer,
	"user_id" varchar,
	"user_name" varchar(255),
	"user_email" varchar(255),
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(50),
	"entity_id" integer,
	"entity_number" varchar(100),
	"details" jsonb,
	"ip_address" varchar(45),
	"user_agent" text,
	"timestamp" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_companies" (
	"user_id" varchar NOT NULL,
	"company_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "user_companies_user_id_company_id_pk" PRIMARY KEY("user_id","company_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "vehicles" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"registration" varchar(20) NOT NULL,
	"make" varchar(100) NOT NULL,
	"model" varchar(100) NOT NULL,
	"driver" varchar(255),
	"mot_date" date,
	"tax_date" date,
	"service_date" date,
	"insurance_date" date,
	"status" varchar(50) DEFAULT 'active' NOT NULL,
	"notes" text,
	"fuel_type" varchar(50),
	"engine_size" varchar(20),
	"colour" varchar(50),
	"mot_data" jsonb,
	"mot_data_fetched_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "vehicles_company_registration_unique" UNIQUE("company_id","registration")
);
--> statement-breakpoint
ALTER TABLE "projects" DROP CONSTRAINT IF EXISTS "projects_contract_number_unique";
--> statement-breakpoint
ALTER TABLE "purchase_orders" ALTER COLUMN "issue_date" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "purchase_orders" ALTER COLUMN "status" SET DEFAULT 'pending';
--> statement-breakpoint
ALTER TABLE "requisitions" ALTER COLUMN "supplier_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "company_id" integer;
--> statement-breakpoint
ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "text" text;
--> statement-breakpoint
ALTER TABLE "email_logs" ADD COLUMN IF NOT EXISTS "html" text;
--> statement-breakpoint
ALTER TABLE "email_queue" ADD COLUMN IF NOT EXISTS "company_id" integer;
--> statement-breakpoint
ALTER TABLE "email_queue" ADD COLUMN IF NOT EXISTS "tracking_token" varchar(100);
--> statement-breakpoint
ALTER TABLE "error_logs" ADD COLUMN IF NOT EXISTS "company_id" integer;
--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "company_id" integer NOT NULL;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "company_id" integer NOT NULL;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "qbprojref" varchar(100);
--> statement-breakpoint
ALTER TABLE "purchase_order_audit_trail" ADD COLUMN IF NOT EXISTS "company_id" integer NOT NULL;
--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "company_id" integer NOT NULL;
--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "financial_controller_note" text;
--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "order_number" varchar(50);
--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "issued_by_id" varchar;
--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "issued_by_name" varchar(255);
--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "issued_at" timestamp;
--> statement-breakpoint
ALTER TABLE "quickbooks_tokens" ADD COLUMN IF NOT EXISTS "company_id" integer NOT NULL;
--> statement-breakpoint
ALTER TABLE "requisitions" ADD COLUMN IF NOT EXISTS "company_id" integer NOT NULL;
--> statement-breakpoint
ALTER TABLE "requisitions" ADD COLUMN IF NOT EXISTS "subcontractor_id" integer;
--> statement-breakpoint
ALTER TABLE "requisitions" ADD COLUMN IF NOT EXISTS "financial_controller_approved_by_id" varchar;
--> statement-breakpoint
ALTER TABLE "requisitions" ADD COLUMN IF NOT EXISTS "financial_controller_approved_by_name" varchar(255);
--> statement-breakpoint
ALTER TABLE "requisitions" ADD COLUMN IF NOT EXISTS "financial_controller_approved_at" timestamp;
--> statement-breakpoint
ALTER TABLE "requisitions" ADD COLUMN IF NOT EXISTS "financial_controller_note" text;
--> statement-breakpoint
ALTER TABLE "requisitions" ADD COLUMN IF NOT EXISTS "works_type" varchar(20);
--> statement-breakpoint
ALTER TABLE "subcontractors" ADD COLUMN IF NOT EXISTS "company_id" integer NOT NULL;
--> statement-breakpoint
ALTER TABLE "subcontractors" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'active' NOT NULL;
--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN IF NOT EXISTS "company_id" integer NOT NULL;
--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN IF NOT EXISTS "categories" text[];
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "emergency_limit" integer DEFAULT 3 NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_seen_at" timestamp;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"app_settings"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"app_settings"'::regclass AND c.contype = 'f' AND a.attname = 'updated_by'
  ) THEN
    ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"emergency_pos"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "emergency_pos" ADD CONSTRAINT "emergency_pos_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"emergency_pos"'::regclass AND c.contype = 'f' AND a.attname = 'project_id'
  ) THEN
    ALTER TABLE "emergency_pos" ADD CONSTRAINT "emergency_pos_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"emergency_pos"'::regclass AND c.contype = 'f' AND a.attname = 'supplier_id'
  ) THEN
    ALTER TABLE "emergency_pos" ADD CONSTRAINT "emergency_pos_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"emergency_pos"'::regclass AND c.contype = 'f' AND a.attname = 'supplier_depot_id'
  ) THEN
    ALTER TABLE "emergency_pos" ADD CONSTRAINT "emergency_pos_supplier_depot_id_supplier_depots_id_fk" FOREIGN KEY ("supplier_depot_id") REFERENCES "public"."supplier_depots"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"emergency_pos"'::regclass AND c.contype = 'f' AND a.attname = 'created_by_id'
  ) THEN
    ALTER TABLE "emergency_pos" ADD CONSTRAINT "emergency_pos_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"emergency_pos"'::regclass AND c.contype = 'f' AND a.attname = 'reconciled_by_id'
  ) THEN
    ALTER TABLE "emergency_pos" ADD CONSTRAINT "emergency_pos_reconciled_by_id_users_id_fk" FOREIGN KEY ("reconciled_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"employee_certifications"'::regclass AND c.contype = 'f' AND a.attname = 'employee_id'
  ) THEN
    ALTER TABLE "employee_certifications" ADD CONSTRAINT "employee_certifications_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"employee_certifications"'::regclass AND c.contype = 'f' AND a.attname = 'certification_type_id'
  ) THEN
    ALTER TABLE "employee_certifications" ADD CONSTRAINT "employee_certifications_certification_type_id_certification_types_id_fk" FOREIGN KEY ("certification_type_id") REFERENCES "public"."certification_types"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"employees"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"employees"'::regclass AND c.contype = 'f' AND a.attname = 'job_role_id'
  ) THEN
    ALTER TABLE "employees" ADD CONSTRAINT "employees_job_role_id_job_roles_id_fk" FOREIGN KEY ("job_role_id") REFERENCES "public"."job_roles"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"insurance_documents"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "insurance_documents" ADD CONSTRAINT "insurance_documents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"insurance_documents"'::regclass AND c.contype = 'f' AND a.attname = 'added_by_id'
  ) THEN
    ALTER TABLE "insurance_documents" ADD CONSTRAINT "insurance_documents_added_by_id_users_id_fk" FOREIGN KEY ("added_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"system_logs"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "system_logs" ADD CONSTRAINT "system_logs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"system_logs"'::regclass AND c.contype = 'f' AND a.attname = 'user_id'
  ) THEN
    ALTER TABLE "system_logs" ADD CONSTRAINT "system_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"user_companies"'::regclass AND c.contype = 'f' AND a.attname = 'user_id'
  ) THEN
    ALTER TABLE "user_companies" ADD CONSTRAINT "user_companies_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"user_companies"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "user_companies" ADD CONSTRAINT "user_companies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"vehicles"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_app_settings_company_id" ON "app_settings" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_emergency_pos_company_id" ON "emergency_pos" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_employee_certifications_employee_type" ON "employee_certifications" USING btree ("employee_id","certification_type_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_employees_company_id" ON "employees" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_insurance_documents_company_id" ON "insurance_documents" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_system_logs_user_id" ON "system_logs" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_system_logs_action" ON "system_logs" USING btree ("action");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_system_logs_timestamp" ON "system_logs" USING btree ("timestamp");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_system_logs_company_id" ON "system_logs" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vehicles_company_id" ON "vehicles" USING btree ("company_id");
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"email_logs"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"email_queue"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "email_queue" ADD CONSTRAINT "email_queue_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"error_logs"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "error_logs" ADD CONSTRAINT "error_logs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"notifications"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "notifications" ADD CONSTRAINT "notifications_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"projects"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "projects" ADD CONSTRAINT "projects_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"purchase_order_audit_trail"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "purchase_order_audit_trail" ADD CONSTRAINT "purchase_order_audit_trail_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"purchase_orders"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"purchase_orders"'::regclass AND c.contype = 'f' AND a.attname = 'issued_by_id'
  ) THEN
    ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_issued_by_id_users_id_fk" FOREIGN KEY ("issued_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"quickbooks_tokens"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "quickbooks_tokens" ADD CONSTRAINT "quickbooks_tokens_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"requisitions"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"requisitions"'::regclass AND c.contype = 'f' AND a.attname = 'subcontractor_id'
  ) THEN
    ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_subcontractor_id_subcontractors_id_fk" FOREIGN KEY ("subcontractor_id") REFERENCES "public"."subcontractors"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"requisitions"'::regclass AND c.contype = 'f' AND a.attname = 'financial_controller_approved_by_id'
  ) THEN
    ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_financial_controller_approved_by_id_users_id_fk" FOREIGN KEY ("financial_controller_approved_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"subcontractors"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "subcontractors" ADD CONSTRAINT "subcontractors_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  -- Skip when the column already has a foreign key, whatever it was named.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"suppliers"'::regclass AND c.contype = 'f' AND a.attname = 'company_id'
  ) THEN
    ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_logs_company_id" ON "email_logs" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_logs_tracking_token" ON "email_logs" USING btree ("tracking_token");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_logs_entity" ON "email_logs" USING btree ("email_type","entity_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_queue_company_id" ON "email_queue" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_email_queue_status_scheduled" ON "email_queue" USING btree ("status","scheduled_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_error_logs_company_id" ON "error_logs" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_notifications_company_id" ON "notifications" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_notifications_user_unread" ON "notifications" USING btree ("user_id","is_read");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_project_preferred_suppliers_project_supplier" ON "project_preferred_suppliers" USING btree ("project_id","supplier_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_projects_company_id" ON "projects" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_purchase_order_audit_trail_company_id" ON "purchase_order_audit_trail" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_purchase_orders_company_id" ON "purchase_orders" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_purchase_orders_requisition_id" ON "purchase_orders" USING btree ("requisition_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_quickbooks_tokens_company_id" ON "quickbooks_tokens" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_requisition_items_requisition_id" ON "requisition_items" USING btree ("requisition_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_requisitions_company_id" ON "requisitions" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_requisitions_project_id" ON "requisitions" USING btree ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_requisitions_supplier_id" ON "requisitions" USING btree ("supplier_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_requisitions_status" ON "requisitions" USING btree ("company_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_subcontractors_company_id" ON "subcontractors" USING btree ("company_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_supplier_depots_supplier_id" ON "supplier_depots" USING btree ("supplier_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_supplier_items_supplier_id" ON "supplier_items" USING btree ("supplier_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_suppliers_company_id" ON "suppliers" USING btree ("company_id");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "projects" ADD CONSTRAINT "projects_company_contract_number_unique" UNIQUE("company_id","contract_number");
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL;
END $$;
