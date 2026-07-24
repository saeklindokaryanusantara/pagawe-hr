-- Pagawe HR: Phase 8 - Company profile settings for the payslip PDF output
-- Singleton table (id = 1) holding the company name, address, and logo shown
-- on every payslip. The logo is stored as a data URI (base64) so no storage
-- bucket is required. Managed from System Settings.
--
-- New table -> run as the default owner: psql -U postgres -d postgres

CREATE TABLE IF NOT EXISTS company_settings (
    id INT PRIMARY KEY DEFAULT 1,
    company_name TEXT,
    company_address TEXT,
    logo_url TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT company_settings_singleton CHECK (id = 1)
);

-- Ensure the single row exists so the app can always UPDATE it.
INSERT INTO company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated users to read company_settings" ON company_settings FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to insert company_settings" ON company_settings FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));
CREATE POLICY "Allow authenticated users to update company_settings" ON company_settings FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid())));

-- Refresh PostgREST schema cache so the API exposes the new table immediately.
NOTIFY pgrst, 'reload schema';
