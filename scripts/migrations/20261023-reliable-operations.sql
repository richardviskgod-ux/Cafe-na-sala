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
CREATE TABLE IF NOT EXISTS nfe_imports (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  access_key text NOT NULL,
  invoice_number text NOT NULL,
  series text NOT NULL DEFAULT '1',
  supplier_name text NOT NULL,
  supplier_cnpj text NOT NULL,
  total_value numeric(12, 2) NOT NULL DEFAULT 0,
  items_count integer NOT NULL DEFAULT 0,
  bills_created integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS nfe_imports_user_key_unique ON nfe_imports (user_id, access_key);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS vehicle_id integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS vehicle_label text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS pdv_paid_at timestamp;
CREATE TABLE IF NOT EXISTS order_parts (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  order_id integer NOT NULL,
  product_id integer NOT NULL,
  product_name text NOT NULL,
  quantity integer NOT NULL,
  unit_price numeric(10, 2) NOT NULL,
  status text NOT NULL DEFAULT 'reserved',
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS order_parts_user_order_idx ON order_parts (user_id, order_id);
COMMIT;
