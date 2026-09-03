-- A requirement cannot be ASSIGNED to nobody.
--
-- `ON DELETE SET NULL` let deleting a broker profile null the assignment while
-- leaving status = 'ASSIGNED', producing rows that claimed to be assigned with
-- no broker and no live lead_assignment. The admin lead list showed them as
-- "Unassigned / ASSIGNED", which is how this was found.

-- Orphans are leads nobody holds: return them to the unassigned queue.
UPDATE requirements
SET status = 'NEW', assigned_at = NULL
WHERE assigned_broker_profile_id IS NULL
  AND status IN ('ASSIGNED', 'IN_PROGRESS');

ALTER TABLE requirements
  ADD CONSTRAINT requirements_assigned_has_broker
  CHECK (status NOT IN ('ASSIGNED', 'IN_PROGRESS') OR assigned_broker_profile_id IS NOT NULL);

-- And stop the orphaning at source: a broker holding leads is deactivated, not
-- deleted — the same rule users already follow, for the same reason (the
-- evidence chain behind a commission claim must survive).
ALTER TABLE requirements
  DROP CONSTRAINT requirements_assigned_broker_profile_id_fkey,
  ADD CONSTRAINT requirements_assigned_broker_profile_id_fkey
    FOREIGN KEY (assigned_broker_profile_id) REFERENCES broker_profiles(id)
    ON DELETE RESTRICT ON UPDATE CASCADE;
