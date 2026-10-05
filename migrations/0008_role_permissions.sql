-- Administrator overrides to the default role permissions.
-- One row = an explicit grant/deny for (role, permission); no row = the default in shared/permissions.ts.
-- Idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS "role_permissions" (
  "role" varchar(50) NOT NULL,
  "permission" varchar(100) NOT NULL,
  "granted" boolean NOT NULL,
  "updated_at" timestamp DEFAULT now(),
  "updated_by_name" varchar(255),
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role", "permission")
);
