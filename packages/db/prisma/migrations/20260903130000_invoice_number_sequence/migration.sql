-- Invoice numbers must be sequential and gapless-ish, and two brokers closing
-- deals at the same moment must not race for the same number.
--
-- A sequence is atomic and needs no locking; "SELECT max(number)+1" in
-- application code is the version that silently issues duplicates under load.
CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1;
GRANT USAGE, SELECT ON SEQUENCE invoice_number_seq TO rebms_app;
