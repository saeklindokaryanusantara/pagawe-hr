-- Pagawe HR: Phase 5 - Add BPJS deduction column to payroll
-- Adds the employee-side BPJS deduction (Potongan BPJS) to the deductions group.

ALTER TABLE payroll ADD COLUMN IF NOT EXISTS deduction_bpjs NUMERIC NOT NULL DEFAULT 0;

-- Refresh PostgREST schema cache so the API exposes the new column immediately.
NOTIFY pgrst, 'reload schema';
