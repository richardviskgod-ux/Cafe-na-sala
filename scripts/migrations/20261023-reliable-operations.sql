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
CREATE TABLE IF NOT EXISTS yuki_coin_settings (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  coins_per_real numeric(8, 2) NOT NULL DEFAULT 1.00,
  min_sale_value numeric(10, 2) NOT NULL DEFAULT 10.00,
  packages jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS yuki_coin_settings_user_unique ON yuki_coin_settings (user_id);
CREATE TABLE IF NOT EXISTS yuki_coin_wallets (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  client_id integer NOT NULL,
  balance integer NOT NULL DEFAULT 0,
  total_earned integer NOT NULL DEFAULT 0,
  total_spent integer NOT NULL DEFAULT 0,
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS yuki_coin_wallet_user_client_unique ON yuki_coin_wallets (user_id, client_id);
CREATE TABLE IF NOT EXISTS yuki_coin_transactions (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  client_id integer NOT NULL,
  type text NOT NULL,
  amount integer NOT NULL,
  balance_after integer NOT NULL,
  description text NOT NULL,
  sale_id integer,
  store_item_id integer,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS yuki_coin_tx_user_client_idx ON yuki_coin_transactions (user_id, client_id);
CREATE INDEX IF NOT EXISTS yuki_coin_tx_user_sale_idx ON yuki_coin_transactions (user_id, sale_id);
CREATE TABLE IF NOT EXISTS yuki_coin_store_items (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  name text NOT NULL,
  description text,
  coin_cost integer NOT NULL,
  product_id integer,
  image_url text,
  stock_limit integer,
  redeemed_count integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS yuki_coin_store_user_idx ON yuki_coin_store_items (user_id);
COMMIT;
