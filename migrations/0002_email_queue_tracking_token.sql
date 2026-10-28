ALTER TABLE "email_queue" ADD COLUMN IF NOT EXISTS "tracking_token" varchar(100);
