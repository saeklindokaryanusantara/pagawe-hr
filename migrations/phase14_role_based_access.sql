-- Pagawe HR: Phase 14 - Role-based access control
--
-- Until now every authenticated user with a profile could read and write every
-- table, so the roles created in phase 13 were labels only. This enforces them:
--
--   payroll          -> System Admin + Finance Admin only
--   settings data    -> System Admin writes (companies, departments,
--                       company_settings); everyone still READS companies and
--                       departments, which the company switcher and the
--                       employee form need.
--   everything else  -> unchanged (any user with a profile)
--
-- It also closes a privilege-escalation hole: `profiles` let a user UPDATE
-- their own row, which now includes their own role.
--
-- Mirrored in the app by src/lib/permissions.js. Keep both in sync.
--
-- OWNERSHIP: run the WHOLE file as `supabase_admin`, which owns these tables:
--   docker exec -i <db> psql -U supabase_admin -d postgres < this.sql
-- Every statement is idempotent, so it is safe to re-run.

-- 1. Make sure a System Admin exists BEFORE the policies below start depending
--    on it — otherwise the owner locks themselves out of Payroll and Settings.
--    Promotes the oldest account if nobody holds the role yet.
DO $$
DECLARE
  owner_id UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE role::TEXT = 'System Admin') THEN
    RAISE NOTICE 'System Admin already present, nothing to promote';
  ELSE
    SELECT u.id INTO owner_id
    FROM auth.users u
    JOIN public.profiles p ON p.id = u.id
    ORDER BY u.created_at ASC
    LIMIT 1;

    IF owner_id IS NULL THEN
      RAISE EXCEPTION 'No profile found to promote to System Admin';
    END IF;

    UPDATE public.profiles SET role = 'System Admin' WHERE id = owner_id;
    RAISE NOTICE 'Promoted % to System Admin',
      (SELECT email FROM auth.users WHERE id = owner_id);
  END IF;
END $$;

-- 2. PAYROLL: System Admin + Finance Admin only.
DROP POLICY IF EXISTS "Allow authenticated users to read payroll" ON payroll;
DROP POLICY IF EXISTS "Allow authenticated users to insert payroll" ON payroll;
DROP POLICY IF EXISTS "Allow authenticated users to update payroll" ON payroll;
DROP POLICY IF EXISTS "Allow authenticated users to delete payroll" ON payroll;
DROP POLICY IF EXISTS "Allow payroll roles to read payroll" ON payroll;
DROP POLICY IF EXISTS "Allow payroll roles to insert payroll" ON payroll;
DROP POLICY IF EXISTS "Allow payroll roles to update payroll" ON payroll;
DROP POLICY IF EXISTS "Allow payroll roles to delete payroll" ON payroll;

CREATE POLICY "Allow payroll roles to read payroll" ON payroll FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT IN ('System Admin', 'Finance Admin')));
CREATE POLICY "Allow payroll roles to insert payroll" ON payroll FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT IN ('System Admin', 'Finance Admin')));
CREATE POLICY "Allow payroll roles to update payroll" ON payroll FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT IN ('System Admin', 'Finance Admin')));
CREATE POLICY "Allow payroll roles to delete payroll" ON payroll FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT IN ('System Admin', 'Finance Admin')));

-- 3. SETTINGS DATA: reads stay open, writes are System Admin only.
--    companies is read by the header company switcher, departments by the
--    employee form, so their SELECT policies are left untouched.
DROP POLICY IF EXISTS "Allow authenticated users to insert companies" ON companies;
DROP POLICY IF EXISTS "Allow authenticated users to update companies" ON companies;
DROP POLICY IF EXISTS "Allow authenticated users to delete companies" ON companies;
DROP POLICY IF EXISTS "Allow System Admin to insert companies" ON companies;
DROP POLICY IF EXISTS "Allow System Admin to update companies" ON companies;
DROP POLICY IF EXISTS "Allow System Admin to delete companies" ON companies;

CREATE POLICY "Allow System Admin to insert companies" ON companies FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to update companies" ON companies FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to delete companies" ON companies FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));

DROP POLICY IF EXISTS "Allow authenticated users to insert departments" ON departments;
DROP POLICY IF EXISTS "Allow authenticated users to update departments" ON departments;
DROP POLICY IF EXISTS "Allow authenticated users to delete departments" ON departments;
DROP POLICY IF EXISTS "Allow System Admin to insert departments" ON departments;
DROP POLICY IF EXISTS "Allow System Admin to update departments" ON departments;
DROP POLICY IF EXISTS "Allow System Admin to delete departments" ON departments;

CREATE POLICY "Allow System Admin to insert departments" ON departments FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to update departments" ON departments FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));
CREATE POLICY "Allow System Admin to delete departments" ON departments FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = 'System Admin'));

-- company_settings only exists once phase 8 has been applied.
DO $$
BEGIN
  IF to_regclass('public.company_settings') IS NULL THEN
    RAISE NOTICE 'company_settings not present, skipping';
    RETURN;
  END IF;

  EXECUTE 'DROP POLICY IF EXISTS "Allow authenticated users to insert company_settings" ON company_settings';
  EXECUTE 'DROP POLICY IF EXISTS "Allow authenticated users to update company_settings" ON company_settings';
  EXECUTE 'DROP POLICY IF EXISTS "Allow System Admin to insert company_settings" ON company_settings';
  EXECUTE 'DROP POLICY IF EXISTS "Allow System Admin to update company_settings" ON company_settings';

  EXECUTE 'CREATE POLICY "Allow System Admin to insert company_settings" ON company_settings FOR INSERT TO authenticated
    WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = ''System Admin''))';
  EXECUTE 'CREATE POLICY "Allow System Admin to update company_settings" ON company_settings FOR UPDATE TO authenticated
    USING (EXISTS (SELECT 1 FROM profiles WHERE id = (select auth.uid()) AND role::TEXT = ''System Admin''))';
END $$;

-- 4. PROFILES: stop users from editing their own role, or deleting the profile
--    that every other policy depends on.
--    The app never writes to profiles (handle_new_user does, and it is
--    SECURITY DEFINER so RLS does not apply), so dropping the self-INSERT
--    policy breaks nothing.
DROP POLICY IF EXISTS "Allow authenticated users to insert profiles" ON profiles;
DROP POLICY IF EXISTS "Allow authenticated users to delete profiles" ON profiles;
DROP POLICY IF EXISTS "Allow System Admin to delete profiles" ON profiles;

CREATE POLICY "Allow System Admin to delete profiles" ON profiles FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = (select auth.uid()) AND p.role::TEXT = 'System Admin'));

-- The self-UPDATE policy stays (a user may rename themselves), but RLS cannot
-- compare OLD and NEW, so a trigger guards the role column.
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS trigger AS $$
BEGIN
  -- No JWT means direct DB access (psql, migrations, the signup trigger) —
  -- that path is already trusted.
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

-- 5. Verify.
SELECT u.email, p.role
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
ORDER BY u.created_at;

SELECT tablename, policyname, cmd
FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('payroll', 'companies', 'departments', 'profiles')
ORDER BY tablename, cmd, policyname;
