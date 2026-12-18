-- Cloudflare D1 Schema for White-Label Restaurant Platform (nimr_db)

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  restaurant_name TEXT NOT NULL DEFAULT 'مطعم النمر',
  restaurant_name_en TEXT NOT NULL DEFAULT 'Al-Nimr Restaurant',
  logo_url TEXT,
  logo_key TEXT,
  icon_192_key TEXT,
  icon_512_key TEXT,
  welcome_message TEXT NOT NULL DEFAULT 'أهلا بيك في مطعم النمر',
  branding_version INTEGER NOT NULL DEFAULT 1,
  hotline TEXT NOT NULL DEFAULT '12554',
  whatsapp_number TEXT NOT NULL DEFAULT '+201000000000',
  address TEXT NOT NULL DEFAULT '',
  tables_count INTEGER NOT NULL DEFAULT 15,
  facebook_enabled INTEGER NOT NULL DEFAULT 0,
  facebook_url TEXT NOT NULL DEFAULT '',
  instagram_enabled INTEGER NOT NULL DEFAULT 0,
  instagram_url TEXT NOT NULL DEFAULT '',
  tiktok_enabled INTEGER NOT NULL DEFAULT 0,
  tiktok_url TEXT NOT NULL DEFAULT '',
  youtube_enabled INTEGER NOT NULL DEFAULT 0,
  youtube_url TEXT NOT NULL DEFAULT '',
  telegram_enabled INTEGER NOT NULL DEFAULT 0,
  telegram_url TEXT NOT NULL DEFAULT '',
  google_client_id TEXT NOT NULL DEFAULT '',
  google_client_secret TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS server_secrets (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  config_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE,
  password TEXT,
  password_hash TEXT,
  password_salt TEXT DEFAULT '',
  display_name TEXT,
  display_name_set INTEGER DEFAULT 1,
  role TEXT DEFAULT 'cashier',
  branch_id TEXT DEFAULT '',
  permissions TEXT DEFAULT '{}',
  provider TEXT DEFAULT 'email',
  created_at TEXT,
  active INTEGER DEFAULT 1,
  verified INTEGER DEFAULT 1,
  status TEXT DEFAULT 'active',
  email_verified INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_en TEXT,
  description TEXT,
  category TEXT NOT NULL,
  sell_price REAL NOT NULL,
  cost_price REAL,
  image_url TEXT,
  is_available INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  customer_uid TEXT,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp_number TEXT,
  written_address TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  order_type TEXT NOT NULL DEFAULT 'delivery',
  pickup_time TEXT,
  placed_while_closed INTEGER NOT NULL DEFAULT 0,
  is_rated INTEGER NOT NULL DEFAULT 0,
  delivery_zone_id TEXT,
  delivery_zone_name TEXT,
  delivery_eta TEXT,
  delivery_lat REAL,
  delivery_lng REAL,
  items_json TEXT NOT NULL,
  subtotal REAL NOT NULL,
  delivery_fee REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  status_history_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  customer_uid TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  extra_phone TEXT,
  whatsapp_number TEXT,
  branch_id TEXT NOT NULL,
  branch_name TEXT NOT NULL,
  table_id TEXT,
  table_number INTEGER,
  seats INTEGER,
  table_count INTEGER NOT NULL DEFAULT 1,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  party_size INTEGER NOT NULL,
  guests_count INTEGER,
  lat REAL,
  lng REAL,
  require_deposit INTEGER NOT NULL DEFAULT 0,
  deposit_amount REAL NOT NULL DEFAULT 0,
  deposit_payment_method TEXT,
  deposit_sender_phone TEXT,
  deposit_sender_name TEXT,
  deposit_proof_url TEXT,
  deposit_ref TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed',
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  order_id TEXT,
  customer_uid TEXT,
  author_name TEXT NOT NULL,
  branch_id TEXT,
  branch_name TEXT,
  rating INTEGER NOT NULL,
  comment TEXT,
  google_link TEXT,
  source TEXT NOT NULL DEFAULT 'website',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications_templates (
  id TEXT PRIMARY KEY,
  title_ar TEXT NOT NULL,
  title_en TEXT,
  message_ar TEXT NOT NULL,
  message_en TEXT,
  trigger_type TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tables (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL,
  table_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  updated_at TEXT NOT NULL
);

-- POS Tables (Hall Cashier, Delivery Cashier, Extras, Voids, Holds, Discounts, Transfers, Shift Closings)
CREATE TABLE IF NOT EXISTS pos_tables (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  seats INTEGER NOT NULL DEFAULT 4,
  area TEXT NOT NULL DEFAULT 'indoor',
  status TEXT NOT NULL DEFAULT 'available',
  reserved_by TEXT DEFAULT '',
  reserved_at TEXT DEFAULT '',
  cleaning_until TEXT DEFAULT '',
  active_order_id TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pos_extras (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  applies_to TEXT NOT NULL DEFAULT 'all',
  required INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pos_orders (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL,
  daily_seq INTEGER NOT NULL DEFAULT 1,
  type TEXT NOT NULL DEFAULT 'hall',
  status TEXT NOT NULL DEFAULT 'open',
  table_id TEXT DEFAULT '',
  table_code TEXT DEFAULT '',
  cashier_uid TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  opened_at TEXT NOT NULL,
  closed_at TEXT DEFAULT '',
  total REAL NOT NULL DEFAULT 0,
  data_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pos_void_logs (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  table_code TEXT DEFAULT '',
  item_name TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  total REAL NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  note TEXT DEFAULT '',
  cashier_uid TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  approved_by_manager INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pos_hold_logs (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  table_code TEXT DEFAULT '',
  item_name TEXT NOT NULL,
  duration_min INTEGER,
  cashier_uid TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  held_at TEXT NOT NULL,
  released_at TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS pos_discount_logs (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  discount_type TEXT NOT NULL,
  discount_value REAL NOT NULL,
  discount_amount REAL NOT NULL,
  promo_code TEXT DEFAULT '',
  reason TEXT DEFAULT '',
  customer_name TEXT DEFAULT '',
  cashier_uid TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  approved_by_manager INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pos_transfer_logs (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  from_table TEXT NOT NULL,
  to_table TEXT NOT NULL,
  cashier_uid TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pos_shift_closings (
  id TEXT PRIMARY KEY,
  shift_number TEXT NOT NULL,
  cashier_uid TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  cashier_role TEXT NOT NULL,
  shift_date TEXT NOT NULL,
  opened_at TEXT NOT NULL,
  closed_at TEXT NOT NULL,
  total_sales REAL NOT NULL DEFAULT 0,
  variance REAL NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 1,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pos_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pos_shift_locks (
  cashier_uid TEXT PRIMARY KEY,
  locked INTEGER NOT NULL DEFAULT 1,
  last_closing_id TEXT DEFAULT '',
  shift_opened_at TEXT DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders (customer_uid);
CREATE INDEX IF NOT EXISTS idx_reservations_customer ON reservations (customer_uid);
CREATE INDEX IF NOT EXISTS idx_reviews_branch ON reviews (branch_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_admins_email ON admins (email);
CREATE INDEX IF NOT EXISTS idx_tables_branch ON tables (branch_id, table_number);
CREATE INDEX IF NOT EXISTS idx_pos_orders_type ON pos_orders (type, status);
CREATE INDEX IF NOT EXISTS idx_pos_orders_opened ON pos_orders (opened_at DESC);
CREATE INDEX IF NOT EXISTS idx_pos_void_created ON pos_void_logs (created_at DESC);

-- Comprehensive Restaurant Suite Tables
CREATE TABLE IF NOT EXISTS suite_coupons (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL DEFAULT 'percent',
  value REAL NOT NULL DEFAULT 0,
  max_discount REAL NOT NULL DEFAULT 0,
  expires_at TEXT DEFAULT '',
  max_uses INTEGER NOT NULL DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  total_saved REAL NOT NULL DEFAULT 0,
  scope TEXT NOT NULL DEFAULT 'both',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_loyalty_accounts (
  phone TEXT PRIMARY KEY,
  name TEXT DEFAULT '',
  birthday TEXT DEFAULT '',
  points INTEGER NOT NULL DEFAULT 0,
  total_spent REAL NOT NULL DEFAULT 0,
  last_birthday_year INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_loyalty_logs (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  type TEXT NOT NULL,
  points INTEGER NOT NULL,
  amount_egp REAL NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_inventory_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg',
  qty REAL NOT NULL DEFAULT 0,
  min_qty REAL NOT NULL DEFAULT 5,
  cost_price REAL NOT NULL DEFAULT 0,
  branch_id TEXT DEFAULT 'main',
  consumed_qty REAL NOT NULL DEFAULT 0,
  waste_qty REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_recipes (
  product_id TEXT PRIMARY KEY,
  product_name TEXT DEFAULT '',
  ingredients_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  materials TEXT DEFAULT '',
  total_due REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_purchase_invoices (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT DEFAULT '',
  items_json TEXT NOT NULL,
  total REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0,
  invoice_date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_employees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'كاشير',
  phone TEXT DEFAULT '',
  monthly_salary REAL NOT NULL DEFAULT 0,
  hire_date TEXT DEFAULT '',
  shift_start TEXT DEFAULT '10:00',
  branch_id TEXT DEFAULT 'main',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_attendance (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  employee_name TEXT DEFAULT '',
  work_date TEXT NOT NULL,
  clock_in TEXT DEFAULT '',
  clock_out TEXT DEFAULT '',
  late_minutes INTEGER NOT NULL DEFAULT 0,
  hours_worked REAL NOT NULL DEFAULT 0,
  status TEXT DEFAULT 'present',
  overtime_egp REAL NOT NULL DEFAULT 0,
  deduction_egp REAL NOT NULL DEFAULT 0,
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS suite_reviews (
  id TEXT PRIMARY KEY,
  order_id TEXT DEFAULT '',
  invoice_number TEXT DEFAULT '',
  customer_name TEXT DEFAULT '',
  customer_phone TEXT DEFAULT '',
  food_rating INTEGER NOT NULL DEFAULT 5,
  service_rating INTEGER NOT NULL DEFAULT 5,
  speed_rating INTEGER NOT NULL DEFAULT 5,
  avg_rating REAL NOT NULL DEFAULT 5,
  note TEXT DEFAULT '',
  alert_sent INTEGER NOT NULL DEFAULT 0,
  branch_id TEXT DEFAULT 'main',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  manager_name TEXT DEFAULT '',
  manager_email TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_reservations (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  table_id TEXT DEFAULT '',
  table_code TEXT DEFAULT '',
  branch_id TEXT DEFAULT 'main',
  res_date TEXT NOT NULL,
  res_time TEXT NOT NULL,
  guests INTEGER NOT NULL DEFAULT 2,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  occasion TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT DEFAULT '',
  whatsapp_reminded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_credit_installments (
  id TEXT PRIMARY KEY,
  order_id TEXT DEFAULT '',
  invoice_number TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT DEFAULT '',
  total REAL NOT NULL,
  paid_today REAL NOT NULL,
  due_later REAL NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_backups (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'auto',
  summary_json TEXT NOT NULL,
  data_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suite_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_suite_att_emp ON suite_attendance (employee_id, work_date);
CREATE INDEX IF NOT EXISTS idx_suite_res_dt ON suite_reservations (res_date, res_time);
CREATE INDEX IF NOT EXISTS idx_suite_rev_created ON suite_reviews (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pos_closings_date ON pos_shift_closings (shift_date DESC);
