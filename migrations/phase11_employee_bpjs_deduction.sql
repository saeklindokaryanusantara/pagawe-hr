-- Pagawe HR: Phase 11 - Employee BPJS Deduction (monthly, fixed)
-- Stored on the employee master so it auto-fills the BPJS Deduction in Payroll
-- each month, like BPJS Allowance.
--
-- NOTE: the `employees` table is owned by `supabase_admin`, not `postgres`,
-- so apply this as: docker exec -i <db> psql -U supabase_admin -d postgres < this.sql

ALTER TABLE employees ADD COLUMN IF NOT EXISTS bpjs_deduction NUMERIC;

-- Refresh PostgREST schema cache so the API exposes the new column immediately.
NOTIFY pgrst, 'reload schema';
