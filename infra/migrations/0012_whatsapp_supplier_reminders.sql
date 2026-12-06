BEGIN;

CREATE TABLE IF NOT EXISTS whatsapp_supplier_reminders (
  tenant_id UUID NOT NULL REFERENCES tenants,
  supplier_gstin TEXT NOT NULL,
  invoice_key TEXT NOT NULL,
  return_period TEXT NOT NULL,
  attempt_ids UUID[] NOT NULL CHECK (cardinality(attempt_ids) BETWEEN 1 AND 3),
  last_attempt_at TIMESTAMPTZ NOT NULL,
  last_outcome TEXT NOT NULL CHECK (last_outcome IN ('PENDING', 'ACCEPTED', 'REJECTED', 'UNKNOWN')),
  PRIMARY KEY (tenant_id, supplier_gstin, invoice_key, return_period)
);

ALTER TABLE whatsapp_supplier_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_supplier_reminders FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON whatsapp_supplier_reminders;
CREATE POLICY tenant_isolation ON whatsapp_supplier_reminders
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE ON whatsapp_supplier_reminders TO taxsetu_app;

COMMIT;
