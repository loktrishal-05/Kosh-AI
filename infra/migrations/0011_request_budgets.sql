BEGIN;

CREATE TABLE IF NOT EXISTS request_budgets (
  tenant_id UUID NOT NULL REFERENCES tenants,
  scope TEXT NOT NULL CHECK (scope IN ('assistant', 'whatsapp_photo')),
  window_start BIGINT NOT NULL,
  used INTEGER NOT NULL CHECK (used > 0),
  PRIMARY KEY (tenant_id, scope)
);

ALTER TABLE request_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_budgets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON request_budgets;
CREATE POLICY tenant_isolation ON request_budgets
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE ON request_budgets TO taxsetu_app;

COMMIT;
