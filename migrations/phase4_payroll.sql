-- Pagawe HR Management System: Phase 4 - Pengolahan Absensi & Rekap Gaji
-- Creates the `payroll` table that stores, per employee per period (bulan/tahun):
--   A. Ringkasan Absensi (attendance summary)
--   B. Komponen Pendapatan (earnings)
--   C. Komponen Potongan (deductions)

CREATE TABLE IF NOT EXISTS payroll (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,

    -- Periode
    period_month INT NOT NULL CHECK (period_month BETWEEN 1 AND 12),
    period_year INT NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),

    -- A. Ringkasan Absensi
    work_days INT NOT NULL DEFAULT 0,          -- Jumlah Hari Kerja
    present_days INT NOT NULL DEFAULT 0,        -- Hadir
    sick_days INT NOT NULL DEFAULT 0,           -- Sakit
    permit_days INT NOT NULL DEFAULT 0,         -- Izin
    absent_days INT NOT NULL DEFAULT 0,         -- Alpha
    overtime_hours NUMERIC NOT NULL DEFAULT 0,  -- Total Jam Lembur
    overtime_days NUMERIC NOT NULL DEFAULT 0,   -- Hari Lembur

    -- B. Komponen Pendapatan (Earnings)
    basic_salary NUMERIC NOT NULL DEFAULT 0,        -- Gaji Pokok
    position_allowance NUMERIC NOT NULL DEFAULT 0,  -- Tunjangan Jabatan
    overtime_allowance NUMERIC NOT NULL DEFAULT 0,  -- Tunjangan Lembur
    bpjs_allowance NUMERIC NOT NULL DEFAULT 0,      -- Tunjangan BPJS

    -- C. Komponen Potongan (Deductions)
    deduction_kasbon NUMERIC NOT NULL DEFAULT 0,    -- Potongan Kasbon
    deduction_training NUMERIC NOT NULL DEFAULT 0,  -- Potongan Pelatihan
    deduction_tax NUMERIC NOT NULL DEFAULT 0,       -- Potongan Pajak (PPH21)
    deduction_other NUMERIC NOT NULL DEFAULT 0,     -- Potongan Lain-lain
    deduction_other_notes TEXT,                     -- Keterangan Potongan Lain-lain

    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    -- Satu rekap per personil per periode
    UNIQUE (employee_id, period_month, period_year),

    -- Keterangan wajib diisi jika Potongan Lain-lain > 0
    CONSTRAINT chk_other_notes_required
        CHECK (deduction_other = 0 OR (deduction_other_notes IS NOT NULL AND btrim(deduction_other_notes) <> ''))
);

-- Index on foreign key column (prevent full table scans on JOINs and CASCADE)
CREATE INDEX IF NOT EXISTS idx_payroll_employee_id ON payroll(employee_id);
CREATE INDEX IF NOT EXISTS idx_payroll_period ON payroll(period_year, period_month);

-- Enable RLS
ALTER TABLE payroll ENABLE ROW LEVEL SECURITY;

-- RLS Policies: restrict to valid internal users (must exist in profiles),
-- consistent with the other business tables.
DROP POLICY IF EXISTS "Allow authenticated users to read payroll" ON payroll;
DROP POLICY IF EXISTS "Allow authenticated users to insert payroll" ON payroll;
DROP POLICY IF EXISTS "Allow authenticated users to update payroll" ON payroll;
DROP POLICY IF EXISTS "Allow authenticated users to delete payroll" ON payroll;

CREATE POLICY "Allow authenticated users to read payroll" ON payroll FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to insert payroll" ON payroll FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to update payroll" ON payroll FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to delete payroll" ON payroll FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
