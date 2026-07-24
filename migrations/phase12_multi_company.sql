-- Pagawe HR: Phase 12 - Multi-company (multi-entity) support
-- Introduces a `companies` table and scopes the core data by company_id:
-- employees, clients, projects, contracts, payroll. Existing rows are
-- backfilled to the SAEKLINDO entity. A second entity (RAUNA) is seeded.
--
-- OWNERSHIP: this touches tables owned by BOTH `supabase_admin` (employees,
-- clients, projects, contracts) and `postgres` (payroll), and the payroll
-- backfill reads `companies` (owned by supabase_admin). Run the WHOLE file as
-- `supabase_admin` (a superuser in the Supabase stack), so it can alter every
-- table and read companies without RLS getting in the way:
--   docker exec -i <db> psql -U supabase_admin -d postgres < this.sql
-- Every statement is idempotent, so it is safe to re-run.

CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    address TEXT,
    logo_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated users to read companies" ON companies;
DROP POLICY IF EXISTS "Allow authenticated users to insert companies" ON companies;
DROP POLICY IF EXISTS "Allow authenticated users to update companies" ON companies;
DROP POLICY IF EXISTS "Allow authenticated users to delete companies" ON companies;
CREATE POLICY "Allow authenticated users to read companies" ON companies FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to insert companies" ON companies FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to update companies" ON companies FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to delete companies" ON companies FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));

-- Seed SAEKLINDO from the existing single company_settings (fallback to defaults).
INSERT INTO companies (code, name, address, logo_url)
SELECT 'SAEKLINDO',
       COALESCE((SELECT company_name FROM company_settings WHERE id = 1), 'PT. SAEKLINDO KARYA NUSANTARA'),
       (SELECT company_address FROM company_settings WHERE id = 1),
       (SELECT logo_url FROM company_settings WHERE id = 1)
WHERE NOT EXISTS (SELECT 1 FROM companies WHERE code = 'SAEKLINDO');

INSERT INTO companies (code, name)
SELECT 'RAUNA', 'PT. Rauna Swatantra Prakasa'
WHERE NOT EXISTS (SELECT 1 FROM companies WHERE code = 'RAUNA');

-- Add company_id to the scoped tables.
ALTER TABLE employees ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);
ALTER TABLE clients   ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);
ALTER TABLE projects  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);
ALTER TABLE payroll   ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);

-- Backfill existing data to SAEKLINDO.
UPDATE employees SET company_id = (SELECT id FROM companies WHERE code = 'SAEKLINDO') WHERE company_id IS NULL;
UPDATE clients   SET company_id = (SELECT id FROM companies WHERE code = 'SAEKLINDO') WHERE company_id IS NULL;
UPDATE projects  SET company_id = (SELECT id FROM companies WHERE code = 'SAEKLINDO') WHERE company_id IS NULL;
UPDATE contracts SET company_id = (SELECT id FROM companies WHERE code = 'SAEKLINDO') WHERE company_id IS NULL;
UPDATE payroll   SET company_id = (SELECT id FROM companies WHERE code = 'SAEKLINDO') WHERE company_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_employees_company_id ON employees(company_id);
CREATE INDEX IF NOT EXISTS idx_clients_company_id ON clients(company_id);
CREATE INDEX IF NOT EXISTS idx_projects_company_id ON projects(company_id);
CREATE INDEX IF NOT EXISTS idx_contracts_company_id ON contracts(company_id);
CREATE INDEX IF NOT EXISTS idx_payroll_company_id ON payroll(company_id);

NOTIFY pgrst, 'reload schema';
