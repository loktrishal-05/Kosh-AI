BEGIN;

CREATE TABLE IF NOT EXISTS whatsapp_events (
  tenant_id UUID NOT NULL REFERENCES tenants,
  wamid TEXT NOT NULL CHECK (length(wamid) BETWEEN 1 AND 512),
  binding TEXT NOT NULL,
  card_id UUID,
  draft JSONB,
  reply JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, wamid),
  UNIQUE (tenant_id, card_id)
);

ALTER TABLE whatsapp_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON whatsapp_events;
CREATE POLICY tenant_isolation ON whatsapp_events
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON whatsapp_events TO taxsetu_app;

COMMIT;
