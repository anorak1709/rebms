-- The two shares must reconstitute the total, exactly.
--
-- Same reasoning as commission_slabs_shares_total_100: a firm share and a
-- broker share that do not add back to the commission are both individually
-- plausible, and the discrepancy surfaces only when someone reconciles a
-- quarter's payouts by hand. The domain rounds the broker's share as the
-- remainder precisely so this holds; the constraint is what proves it stayed
-- true through every write path.
ALTER TABLE invoices
  ADD CONSTRAINT invoices_shares_reconstitute_total
  CHECK (firm_share + broker_share = total_commission);

ALTER TABLE invoices
  ADD CONSTRAINT invoices_amounts_non_negative
  CHECK (total_commission >= 0 AND firm_share >= 0 AND broker_share >= 0 AND deal_value >= 0);

-- A paid invoice records when. An unpaid one must not.
ALTER TABLE invoices
  ADD CONSTRAINT invoices_paid_has_timestamp
  CHECK ((status = 'PAID') = (paid_at IS NOT NULL));
