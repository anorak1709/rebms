-- Spatial derivation and the mandate exclusivity rule.
--
-- Both live here rather than in application code because both are invariants:
-- something that must hold no matter which service, script or console session
-- writes the row.

-- 1. coordinates is derived from latitude/longitude.
--
-- Prisma cannot write a PostGIS column, so latitude and longitude are the
-- writable source of truth and this trigger keeps the geography in step. A
-- generated column would be tidier, but Prisma's drift detection does not model
-- generated-ness and would fight it on every migrate.
CREATE OR REPLACE FUNCTION properties_sync_coordinates()
RETURNS trigger AS $$
BEGIN
  IF NEW.latitude IS NULL OR NEW.longitude IS NULL THEN
    NEW.coordinates := NULL;
  ELSE
    NEW.coordinates := ST_SetSRID(
      ST_MakePoint(NEW.longitude::float8, NEW.latitude::float8), 4326
    )::geography;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER properties_sync_coordinates_trg
  BEFORE INSERT OR UPDATE OF latitude, longitude ON properties
  FOR EACH ROW EXECUTE FUNCTION properties_sync_coordinates();

-- Radius and bounding-box search (FR-06) reads this index.
CREATE INDEX properties_coordinates_gist ON properties USING GIST (coordinates);

-- 2. Domain rule: a property may be represented by more than one broker only if
-- the owner granted a non-exclusive mandate.
--
-- Expressed as a partial unique index so it holds against concurrent writers,
-- which an application-level "check then insert" does not. `is_exclusive` is
-- denormalised onto the mandate for exactly this reason: a partial index cannot
-- reach into the properties table.
CREATE UNIQUE INDEX property_mandates_one_live_exclusive
  ON property_mandates (property_id)
  WHERE is_exclusive AND revoked_at IS NULL;

-- Fast lookup of "who may currently represent this property".
CREATE INDEX property_mandates_live
  ON property_mandates (property_id)
  WHERE revoked_at IS NULL;
