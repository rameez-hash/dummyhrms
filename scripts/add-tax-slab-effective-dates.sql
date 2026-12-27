-- Safe additive change only: no data deleted or modified.
-- Run once in Neon SQL Editor (or any PostgreSQL client).

ALTER TABLE tax_slabs
  ADD COLUMN IF NOT EXISTS effective_from_month INTEGER;

ALTER TABLE tax_slabs
  ADD COLUMN IF NOT EXISTS effective_from_year INTEGER;
