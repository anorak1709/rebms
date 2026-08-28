-- A dedicated, non-owning database role for the application.
--
-- FR-14 calls the audit trail immutable. That cannot be enforced against the
-- table's owner: PostgreSQL always permits an owner to UPDATE and DELETE its
-- own tables, and REVOKE against an owner is silently a no-op. So immutability
-- requires the application to connect as a role that owns nothing.
--
-- Migrations continue to run as the owner (DIRECT_URL); the application and the
-- seed connect as rebms_app (DATABASE_URL).
--
-- The literal password here is a local development credential only. On Supabase
-- the equivalent role is created once, by hand, with a generated secret.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'rebms_app') THEN
    CREATE ROLE rebms_app LOGIN PASSWORD 'rebms_app';
  END IF;
END
$$;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO rebms_app', current_database());
END
$$;

GRANT USAGE ON SCHEMA public TO rebms_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO rebms_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rebms_app;

-- Tables added by later migrations must be reachable without revisiting this file.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO rebms_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO rebms_app;

-- The point of the exercise: the application may append to the audit trail and
-- read it back, and can do nothing else to it.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE audit_log FROM rebms_app;
