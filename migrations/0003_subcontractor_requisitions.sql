-- Add subcontractor_id column to requisitions and make supplier_id nullable
-- This allows requisitions to be raised for subcontractors, not just suppliers
ALTER TABLE requisitions
  ADD COLUMN IF NOT EXISTS subcontractor_id INTEGER REFERENCES subcontractors(id),
  ALTER COLUMN supplier_id DROP NOT NULL;
