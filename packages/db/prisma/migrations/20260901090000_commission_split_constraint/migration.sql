-- A commission split that does not total 100% silently loses or invents money.
--
-- FR-11 computes brokerage from a slab and splits it between the firm and the
-- broker. A slab configured as 60/30 would under-pay by a tenth of every deal,
-- and nothing downstream would notice: both numbers look plausible on their own.
-- The invariant belongs next to the data.
ALTER TABLE commission_slabs
  ADD CONSTRAINT commission_slabs_shares_total_100
  CHECK (firm_share_percent + broker_share_percent = 100);

-- Percentages are percentages.
ALTER TABLE commission_slabs
  ADD CONSTRAINT commission_slabs_shares_in_range
  CHECK (firm_share_percent >= 0 AND broker_share_percent >= 0);

-- A band that ends before it begins matches nothing, so it would be dead
-- configuration that looks live.
ALTER TABLE commission_bands
  ADD CONSTRAINT commission_bands_range_ordered
  CHECK (max_value IS NULL OR max_value > min_value);

ALTER TABLE commission_bands
  ADD CONSTRAINT commission_bands_rate_in_range
  CHECK (rate_percent >= 0 AND rate_percent <= 100);

-- A requirement whose budget floor exceeds its ceiling can never match.
ALTER TABLE requirements
  ADD CONSTRAINT requirements_budget_ordered
  CHECK (budget_min IS NULL OR budget_max >= budget_min);

ALTER TABLE requirements
  ADD CONSTRAINT requirements_bhk_ordered
  CHECK (bhk_min IS NULL OR bhk_max IS NULL OR bhk_max >= bhk_min);

-- At most one live assignment per requirement: two brokers each believing they
-- own a lead is precisely the commission dispute this system exists to prevent.
CREATE UNIQUE INDEX lead_assignments_one_live_per_requirement
  ON lead_assignments (requirement_id)
  WHERE unassigned_at IS NULL;
