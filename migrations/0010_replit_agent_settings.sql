-- Settings > Roles & permissions, legacy company details and self-service password reset.
-- Idempotent: production may already have these from server/ensureTables.ts or db:push.
CREATE TABLE IF NOT EXISTS "company_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"company_name" varchar(255) DEFAULT 'Civcon Civil Engineering Ltd' NOT NULL,
	"registered_address" text DEFAULT '113 Brigshaw Drive, Allerton Bywater, WF10 2HS' NOT NULL,
	"phone" varchar(50) DEFAULT '0800 002 5147' NOT NULL,
	"email" varchar(255) DEFAULT 'info@civconcivils.co.uk' NOT NULL,
	"invoice_email" varchar(255) DEFAULT 'accounts.payable@civconcivils.co.uk' NOT NULL,
	"updated_at" timestamp DEFAULT now(),
	"updated_by_name" varchar(255)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" varchar NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "role_permissions" (
	"role" varchar(50) NOT NULL,
	"permission" varchar(100) NOT NULL,
	"granted" boolean NOT NULL,
	"updated_at" timestamp DEFAULT now(),
	"updated_by_name" varchar(255),
	CONSTRAINT "role_permissions_role_permission_pk" PRIMARY KEY("role","permission")
);
--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "updated_by_name" varchar(255);--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.conrelid = '"password_reset_tokens"'::regclass AND c.contype = 'f' AND a.attname = 'user_id'
  ) THEN
    ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_password_reset_tokens_user_id" ON "password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_password_reset_tokens_token_hash" ON "password_reset_tokens" USING btree ("token_hash");
