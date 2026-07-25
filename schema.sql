-- Enable UUID extension if not exists
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Create Enums
CREATE TYPE employee_status AS ENUM ('Active', 'Inactive', 'On Leave');
CREATE TYPE assignment_type AS ENUM ('Regular', 'Outsourcing', 'Project-based', 'Magang');
CREATE TYPE project_status AS ENUM ('Pending', 'Active', 'Completed', 'On Hold');
CREATE TYPE contract_type AS ENUM ('PKWT', 'PKWTT', 'Magang', 'Outsourcing');
CREATE TYPE contract_status AS ENUM ('Pending', 'Active', 'Expired', 'Terminated');
CREATE TYPE user_role AS ENUM ('System Admin', 'HR Admin', 'Finance Admin');

-- 2. Create Tables

-- Profiles table (extends auth.users)
CREATE TABLE profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role user_role DEFAULT 'HR Admin',
    name TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Departments table
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Companies table (entities). Core data is scoped by company_id.
CREATE TABLE companies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    address TEXT,
    logo_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Employees table
CREATE TABLE employees (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id),
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    position TEXT NOT NULL,
    department TEXT NOT NULL,
    hire_date DATE,
    salary NUMERIC,
    position_allowance NUMERIC,
    bpjs_allowance NUMERIC,
    other_allowance NUMERIC,
    bpjs_deduction NUMERIC,
    bank_name TEXT,
    bank_account TEXT,
    ptkp_status TEXT DEFAULT 'TK/0',
    status employee_status NOT NULL DEFAULT 'Active',
    assignment_type assignment_type,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Clients table
CREATE TABLE clients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id),
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    address TEXT,
    company_type TEXT,
    contact_person TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Projects table
CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id),
    project_name TEXT NOT NULL,
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
    location TEXT,
    status project_status NOT NULL DEFAULT 'Pending',
    start_date DATE,
    end_date DATE,
    budget NUMERIC,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Project Assignments table (Many-to-Many between employees and projects)
CREATE TABLE project_assignments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(employee_id, project_id)
);

-- Contracts table
CREATE TABLE contracts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    contract_type contract_type NOT NULL,
    contract_status contract_status NOT NULL DEFAULT 'Pending',
    start_date DATE NOT NULL,
    end_date DATE,
    document_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Employee Documents table
CREATE TABLE employee_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    document_name TEXT NOT NULL,
    document_type TEXT NOT NULL,
    document_url TEXT NOT NULL,
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Payroll table (Pengolahan Absensi & Rekap Gaji) - one recap per employee per period
CREATE TABLE payroll (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id),
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    period_month INT NOT NULL CHECK (period_month BETWEEN 1 AND 12),
    period_year INT NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),
    -- A. Ringkasan Absensi
    work_days INT NOT NULL DEFAULT 0,
    present_days INT NOT NULL DEFAULT 0,
    sick_days INT NOT NULL DEFAULT 0,
    permit_days INT NOT NULL DEFAULT 0,
    absent_days INT NOT NULL DEFAULT 0,
    overtime_hours NUMERIC NOT NULL DEFAULT 0,
    overtime_days NUMERIC NOT NULL DEFAULT 0,
    -- B. Komponen Pendapatan (Earnings)
    basic_salary NUMERIC NOT NULL DEFAULT 0,
    position_allowance NUMERIC NOT NULL DEFAULT 0,
    overtime_allowance NUMERIC NOT NULL DEFAULT 0,
    bpjs_allowance NUMERIC NOT NULL DEFAULT 0,
    other_allowance NUMERIC NOT NULL DEFAULT 0,
    -- C. Komponen Potongan (Deductions)
    deduction_kasbon NUMERIC NOT NULL DEFAULT 0,
    deduction_training NUMERIC NOT NULL DEFAULT 0,
    deduction_bpjs NUMERIC NOT NULL DEFAULT 0,
    deduction_attendance NUMERIC NOT NULL DEFAULT 0,
    deduction_tax NUMERIC NOT NULL DEFAULT 0,
    deduction_other NUMERIC NOT NULL DEFAULT 0,
    deduction_other_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (employee_id, period_month, period_year),
    CONSTRAINT chk_other_notes_required
        CHECK (deduction_other = 0 OR (deduction_other_notes IS NOT NULL AND btrim(deduction_other_notes) <> ''))
);

-- Company Settings table (singleton) - company profile shown on payslip PDF output
CREATE TABLE company_settings (
    id INT PRIMARY KEY DEFAULT 1,
    company_name TEXT,
    company_address TEXT,
    logo_url TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT company_settings_singleton CHECK (id = 1)
);
INSERT INTO company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Indexes on foreign key columns (prevent full table scans on JOINs and CASCADE)
CREATE INDEX idx_projects_client_id ON projects(client_id);
CREATE INDEX idx_project_assignments_employee_id ON project_assignments(employee_id);
CREATE INDEX idx_project_assignments_project_id ON project_assignments(project_id);
CREATE INDEX idx_contracts_employee_id ON contracts(employee_id);
CREATE INDEX idx_payroll_employee_id ON payroll(employee_id);
CREATE INDEX idx_payroll_period ON payroll(period_year, period_month);
CREATE INDEX idx_employees_company_id ON employees(company_id);
CREATE INDEX idx_clients_company_id ON clients(company_id);
CREATE INDEX idx_projects_company_id ON projects(company_id);
CREATE INDEX idx_contracts_company_id ON contracts(company_id);
CREATE INDEX idx_payroll_company_id ON payroll(company_id);

-- 3. Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;

-- 4. Basic RLS Policies
-- Restrict access to users who have a valid profile

-- Profiles: users read all profiles and update their own (the role column is
-- guarded by the prevent_role_escalation trigger below). Rows are created by
-- handle_new_user and removed by a System Admin only.
CREATE POLICY "Allow authenticated users to read profiles" ON profiles FOR SELECT TO authenticated USING ((select auth.uid()) IS NOT NULL);
CREATE POLICY "Allow authenticated users to update profiles" ON profiles FOR UPDATE TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "Allow System Admin to delete profiles" ON profiles FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = (select auth.uid()) AND p.role::TEXT = 'System Admin'));

-- Business tables: Restrict to valid internal users (must exist in profiles)
-- Settings data: everyone reads (the company switcher and the employee form
-- need it), only a System Admin writes.
CREATE POLICY "Allow authenticated users to read companies" ON companies FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow System Admin to insert companies" ON companies FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to update companies" ON companies FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to delete companies" ON companies FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));

CREATE POLICY "Allow authenticated users to read departments" ON departments FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow System Admin to insert departments" ON departments FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to update departments" ON departments FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to delete departments" ON departments FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));

CREATE POLICY "Allow authenticated users to read employees" ON employees FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to insert employees" ON employees FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to update employees" ON employees FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to delete employees" ON employees FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));

CREATE POLICY "Allow authenticated users to read clients" ON clients FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to insert clients" ON clients FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to update clients" ON clients FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to delete clients" ON clients FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));

CREATE POLICY "Allow authenticated users to read projects" ON projects FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to insert projects" ON projects FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to update projects" ON projects FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to delete projects" ON projects FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));

CREATE POLICY "Allow authenticated users to read project_assignments" ON project_assignments FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to insert project_assignments" ON project_assignments FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to update project_assignments" ON project_assignments FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to delete project_assignments" ON project_assignments FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));

CREATE POLICY "Allow authenticated users to read contracts" ON contracts FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to insert contracts" ON contracts FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to update contracts" ON contracts FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to delete contracts" ON contracts FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));

-- Payroll: salary data is limited to the finance side.
CREATE POLICY "Allow payroll roles to read payroll" ON payroll FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT IN ('System Admin', 'Finance Admin')));
CREATE POLICY "Allow payroll roles to insert payroll" ON payroll FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT IN ('System Admin', 'Finance Admin')));
CREATE POLICY "Allow payroll roles to update payroll" ON payroll FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT IN ('System Admin', 'Finance Admin')));
CREATE POLICY "Allow payroll roles to delete payroll" ON payroll FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT IN ('System Admin', 'Finance Admin')));

CREATE POLICY "Allow authenticated users to read company_settings" ON company_settings FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow System Admin to insert company_settings" ON company_settings FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to update company_settings" ON company_settings FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));

-- 5. Trigger to automatically create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, name, role)
  VALUES (new.id, split_part(new.email, '@', 1), 'HR Admin');
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- Lock down: only callable by trigger, not directly by any user
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;

-- Drop trigger if exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Create trigger on auth.users
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 6. Guard the role column: RLS cannot compare OLD and NEW, so without this a
-- user could promote themselves through the self-UPDATE policy on profiles.
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS trigger AS $$
BEGIN
  -- No JWT means direct DB access (psql, migrations, the signup trigger).
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     AND NOT EXISTS (
       SELECT 1 FROM public.profiles p
       WHERE p.id = auth.uid() AND p.role::TEXT = 'System Admin'
     ) THEN
    RAISE EXCEPTION 'Only a System Admin can change a profile role';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

REVOKE EXECUTE ON FUNCTION public.prevent_role_escalation() FROM public;
REVOKE EXECUTE ON FUNCTION public.prevent_role_escalation() FROM anon;
REVOKE EXECUTE ON FUNCTION public.prevent_role_escalation() FROM authenticated;

DROP TRIGGER IF EXISTS on_profile_role_change ON profiles;

CREATE TRIGGER on_profile_role_change
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE PROCEDURE public.prevent_role_escalation();
