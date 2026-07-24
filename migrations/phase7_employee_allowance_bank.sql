-- Pagawe HR: Phase 7 - Employee master fields for payroll auto-fill + bank account
-- Position Allowance and BPJS Allowance are now stored on the employee and
-- auto-filled into Payroll (just like Basic Salary / employees.salary).
-- Bank account details are captured for the payslip "Account Number".
--
-- NOTE: the `employees` table is owned by `supabase_admin`, not `postgres`,
-- so apply this as: docker exec -i <db> psql -U supabase_admin -d postgres < this.sql
-- (running as postgres fails with "must be owner of table employees").

ALTER TABLE employees ADD COLUMN IF NOT EXISTS position_allowance NUMERIC;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS bpjs_allowance NUMERIC;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS bank_account TEXT;

-- Refresh PostgREST schema cache so the API exposes the new columns immediately.
NOTIFY pgrst, 'reload schema';
