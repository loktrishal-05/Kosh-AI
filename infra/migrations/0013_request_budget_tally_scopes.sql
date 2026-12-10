-- The Tally routes charge their own hourly budgets (bill reads, typed-entry and bank-statement assist).
-- 0011 only allowed the Ask Kosh and WhatsApp scopes, so every charge from those routes failed the CHECK.
BEGIN;

ALTER TABLE request_budgets DROP CONSTRAINT IF EXISTS request_budgets_scope_check;
ALTER TABLE request_budgets ADD CONSTRAINT request_budgets_scope_check
  CHECK (scope IN ('assistant', 'whatsapp_photo', 'tally_assist', 'bill_reader'));

COMMIT;
