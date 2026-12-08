-- Additive only. Existing rows remain unchanged.
BEGIN;
ALTER TABLE returns ADD COLUMN IF NOT EXISTS request_id text;
ALTER TABLE returns ADD COLUMN IF NOT EXISTS request_hash text;
ALTER TABLE returns ADD COLUMN IF NOT EXISTS cash_entry_id integer;
ALTER TABLE returns ADD COLUMN IF NOT EXISTS replacement_sale_id integer;
CREATE UNIQUE INDEX IF NOT EXISTS returns_user_request_unique ON returns(user_id, request_id);
ALTER TABLE price_history ADD COLUMN IF NOT EXISTS old_cost numeric(12,2);
ALTER TABLE price_history ADD COLUMN IF NOT EXISTS new_cost numeric(12,2);
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS trade_name varchar(255);
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS registration_status varchar(100);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS assistant_config jsonb;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS business_profile varchar(30) NOT NULL DEFAULT 'geral';
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS expected_balance numeric(12, 2);
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS blind_count_breakdown jsonb;
COMMIT;
