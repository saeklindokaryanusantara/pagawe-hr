-- Pagawe HR: Phase 6 - Add attendance deduction column to payroll
-- Stores the auto-computed attendance deduction:
--   (basic_salary / work_days) * (permit_days + absent_days)

ALTER TABLE payroll ADD COLUMN IF NOT EXISTS deduction_attendance NUMERIC NOT NULL DEFAULT 0;

-- Refresh PostgREST schema cache so the API exposes the new column immediately.
NOTIFY pgrst, 'reload schema';
