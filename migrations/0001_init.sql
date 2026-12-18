-- Cloudflare D1 Core Schema Migration (0001_init.sql)
-- Idempotent & non-destructive: uses CREATE TABLE IF NOT EXISTS only.

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE,
  password TEXT,
  role TEXT,
  permissions TEXT,
  branch TEXT,
  active INTEGER DEFAULT 1,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name_ar TEXT,
  name_en TEXT,
  desc_ar TEXT,
  desc_en TEXT,
  price REAL,
  cost REAL,
  unit TEXT,
  category TEXT,
  image TEXT,
  stock_quantity INTEGER DEFAULT -1,
  active INTEGER DEFAULT 1,
  is_available INTEGER DEFAULT 1,
  pinned_best_seller INTEGER DEFAULT 0,
  bogo_offer INTEGER DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name_ar TEXT,
  name_en TEXT
);

CREATE TABLE IF NOT EXISTS tables (
  id TEXT PRIMARY KEY,
  name TEXT,
  branch_id TEXT DEFAULT 'downtown',
  table_number INTEGER,
  seats INTEGER DEFAULT 4,
  location TEXT DEFAULT 'indoor',
  status TEXT DEFAULT 'available',
  opened_at TEXT,
  cashier_email TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number INTEGER,
  table_id TEXT,
  type TEXT,
  cashier_email TEXT,
  cashier_role TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  address TEXT,
  total REAL,
  discount REAL,
  status TEXT,
  payment_method TEXT,
  created_at TEXT,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT,
  product_name TEXT,
  qty INTEGER,
  price REAL,
  extras TEXT,
  note TEXT,
  status TEXT
);

CREATE TABLE IF NOT EXISTS voids (
  id TEXT PRIMARY KEY,
  order_id TEXT,
  product_name TEXT,
  price REAL,
  reason TEXT,
  note TEXT,
  cashier_email TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS closings (
  id TEXT PRIMARY KEY,
  cashier_email TEXT,
  cashier_role TEXT,
  shift_date TEXT,
  total_orders INTEGER,
  total_sales REAL,
  cash_total REAL,
  visa_total REAL,
  wallet_total REAL,
  commission REAL,
  net REAL,
  delivered REAL,
  difference REAL,
  created_at TEXT
);

INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES
  ('whatsapp_number', '01034285561', datetime('now')),
  ('restaurant_name', 'مطعم النمر', datetime('now')),
  ('restaurant_address', '', datetime('now')),
  ('restaurant_phone', '12554', datetime('now')),
  ('logo_url', '', datetime('now')),
  ('delivery_fee', '25', datetime('now')),
  ('min_order', '0', datetime('now')),
  ('restaurant_commission_percent', '10', datetime('now')),
  ('payment_gateway_active', 'manual', datetime('now')),
  ('working_hours', '11:00 - 02:00', datetime('now'));
