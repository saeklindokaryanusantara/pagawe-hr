-- Pagawe HR: Phase 13 - Staff accounts (HR & Finance/Accounting)
--
-- Creates two login accounts next to the existing super admin:
--   hr@hr.saeklindo.tech  -> profiles.role = 'HR Admin'
--   fa@hr.saeklindo.tech  -> profiles.role = 'Finance Admin' (new enum value)
--
-- PASSWORD: the accounts reuse the super admin's `encrypted_password` hash
-- verbatim, so both log in with exactly the same password as the super admin
-- WITHOUT the plaintext ever being typed anywhere. The super admin row is
-- detected as the profile with role 'System Admin', falling back to the oldest
-- row in auth.users.
--
-- OWNERSHIP: this writes to the `auth` schema and to `profiles` (owned by
-- supabase_admin), so run the WHOLE file as `supabase_admin`:
--   docker exec -i <db> psql -U supabase_admin -d postgres < this.sql
-- Every statement is idempotent; re-running re-syncs the passwords and roles.

-- 1. Finance & Accounting needs its own role value.
--    Must stay a standalone statement: a new enum value cannot be used inside
--    the same transaction that adds it.
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'Finance Admin';

-- 2. Create (or re-sync) the two accounts.
DO $$
DECLARE
  admin_row  auth.users%ROWTYPE;
  target     RECORD;
  col        RECORD;
  uid        UUID;
  identity   JSONB;
BEGIN
  SELECT u.* INTO admin_row
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE u.email NOT IN ('hr@hr.saeklindo.tech', 'fa@hr.saeklindo.tech')
  ORDER BY (p.role::TEXT = 'System Admin') DESC NULLS LAST, u.created_at ASC
  LIMIT 1;

  IF admin_row.id IS NULL THEN
    RAISE EXCEPTION 'No super admin found in auth.users to copy the password hash from';
  END IF;

  RAISE NOTICE 'Copying password hash from %', admin_row.email;

  FOR target IN
    SELECT * FROM (VALUES
      ('hr@hr.saeklindo.tech', 'HR Staff',             'HR Admin'),
      ('fa@hr.saeklindo.tech', 'Finance & Accounting', 'Finance Admin')
    ) AS t(email, full_name, role)
  LOOP
    SELECT id INTO uid FROM auth.users WHERE email = target.email;

    IF uid IS NULL THEN
      uid := gen_random_uuid();

      -- Only columns that exist in every GoTrue version are listed; the rest
      -- fall back to their defaults.
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, created_at, updated_at,
        raw_app_meta_data, raw_user_meta_data
      ) VALUES (
        admin_row.instance_id, uid,
        COALESCE(admin_row.aud, 'authenticated'),
        COALESCE(admin_row.role, 'authenticated'),
        target.email, admin_row.encrypted_password,
        NOW(), NOW(), NOW(),
        '{"provider":"email","providers":["email"]}'::JSONB,
        jsonb_build_object('name', target.full_name)
      );

      -- GoTrue chokes on NULL token columns; blank them out wherever the
      -- column exists in this version.
      FOR col IN
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'auth' AND table_name = 'users'
          AND column_name IN (
            'confirmation_token', 'recovery_token', 'email_change',
            'email_change_token_new', 'email_change_token_current',
            'phone_change', 'phone_change_token', 'reauthentication_token'
          )
      LOOP
        EXECUTE format(
          'UPDATE auth.users SET %I = '''' WHERE id = %L AND %I IS NULL',
          col.column_name, uid, col.column_name
        );
      END LOOP;

      -- Email/password sign-in needs a matching identity row. Older GoTrue
      -- keyed it by a text `id`; newer versions added `provider_id`.
      identity := jsonb_build_object(
        'sub', uid::TEXT, 'email', target.email,
        'email_verified', TRUE, 'phone_verified', FALSE
      );

      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'auth' AND table_name = 'identities'
          AND column_name = 'provider_id'
      ) THEN
        EXECUTE format(
          'INSERT INTO auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
           VALUES (gen_random_uuid(), %L, %L, %L, ''email'', NOW(), NOW(), NOW())',
          uid::TEXT, uid, identity
        );
      ELSE
        EXECUTE format(
          'INSERT INTO auth.identities (id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
           VALUES (%L, %L, %L, ''email'', NOW(), NOW(), NOW())',
          uid::TEXT, uid, identity
        );
      END IF;
    ELSE
      -- Account already there: re-sync it with the super admin's password.
      UPDATE auth.users
         SET encrypted_password = admin_row.encrypted_password,
             email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
             updated_at         = NOW()
       WHERE id = uid;
    END IF;

    -- handle_new_user() already created a bare profile; give it the real
    -- name and role.
    INSERT INTO public.profiles (id, name, role)
    VALUES (uid, target.full_name, target.role::user_role)
    ON CONFLICT (id) DO UPDATE
      SET name = EXCLUDED.name,
          role = EXCLUDED.role;
  END LOOP;
END $$;

-- 3. Verify.
SELECT u.email, p.name, p.role, u.email_confirmed_at IS NOT NULL AS confirmed,
       i.provider IS NOT NULL AS has_identity
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
LEFT JOIN auth.identities i ON i.user_id = u.id AND i.provider = 'email'
ORDER BY u.created_at;
