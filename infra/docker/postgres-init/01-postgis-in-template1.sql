-- Install PostGIS into template1 so every database created afterwards inherits it.
--
-- The postgis/postgis image installs the extension into the default database
-- only. Prisma's `migrate dev` creates a throwaway shadow database from
-- template1 and replays the whole migration history into it; without this, the
-- first migration that mentions a geography column fails there with
-- `type "geography" does not exist`, even though the real database is fine.
\connect template1
CREATE EXTENSION IF NOT EXISTS postgis;
