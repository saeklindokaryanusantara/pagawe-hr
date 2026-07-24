-- Pagawe HR: Phase 10 - Other Allowance earning
-- Adds an "Other Allowance" earning to payroll, and to the employee master so
-- it auto-fills into Payroll like Position / BPJS Allowance.
--
-- OWNERSHIP: `payroll` is owned by `postgres`; `employees` is owned by
-- `supabase_admin`. Apply each ALTER as the matching owner:
--   docker exec -i <db> psql -U postgres       -d postgres -c "ALTER TABLE payroll   ADD COLUMN IF NOT EXISTS other_allowance NUMERIC NOT NULL DEFAULT 0;"
--   docker exec -i <db> psql -U supabase_admin -d postgres -c "ALTER TABLE employees ADD COLUMN IF NOT EXISTS other_allowance NUMERIC; NOTIFY pgrst, 'reload schema';"

ALTER TABLE payroll   ADD COLUMN IF NOT EXISTS other_allowance NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS other_allowance NUMERIC;

-- Refresh PostgREST schema cache so the API exposes the new columns immediately.
NOTIFY pgrst, 'reload schema';
