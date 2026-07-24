-- Pagawe HR: Phase 9 - Employee PTKP status for automatic PPh21 (TER) calculation
-- PTKP status (TK/0 .. K/3) determines the TER category (A/B/C) used by the
-- monthly PPh21 auto-calculation in Payroll (PP 58/2023 & PMK 168/2023).
--
-- NOTE: the `employees` table is owned by `supabase_admin`, not `postgres`,
-- so apply this as: docker exec -i <db> psql -U supabase_admin -d postgres < this.sql
-- (running as postgres fails with "must be owner of table employees").

ALTER TABLE employees ADD COLUMN IF NOT EXISTS ptkp_status TEXT DEFAULT 'TK/0';

-- Refresh PostgREST schema cache so the API exposes the new column immediately.
NOTIFY pgrst, 'reload schema';
