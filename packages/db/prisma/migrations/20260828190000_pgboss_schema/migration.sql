-- pg-boss keeps its queue tables in their own schema.
--
-- The schema is created here, by the migration owner, rather than letting
-- pg-boss create it at boot: the application role has no CREATE privilege on
-- the database, and granting it one purely so a library can bootstrap itself
-- would widen the role that ADR-0007's audit immutability depends on.
--
-- CREATE inside the schema *is* granted, so pg-boss still manages its own
-- tables and its own migrations between versions.

CREATE SCHEMA IF NOT EXISTS pgboss;
GRANT USAGE, CREATE ON SCHEMA pgboss TO rebms_app;
