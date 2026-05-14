-- Persist email body in email_logs so cleanup of email_queue does not destroy the audit trail
ALTER TABLE email_logs
  ADD COLUMN IF NOT EXISTS text TEXT,
  ADD COLUMN IF NOT EXISTS html TEXT;
