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
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  password_salt TEXT,
  name TEXT NOT NULL,
  display_name TEXT,
  display_name_set INTEGER NOT NULL DEFAULT 0,
  whatsapp_number TEXT,
  phone TEXT,
  saved_address TEXT,
  role TEXT NOT NULL DEFAULT 'customer',
  provider TEXT NOT NULL DEFAULT 'email',
  avatar_url TEXT,
  created_at TEXT NOT NULL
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

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders (customer_uid);
CREATE INDEX IF NOT EXISTS idx_reservations_customer ON reservations (customer_uid);
CREATE INDEX IF NOT EXISTS idx_reviews_branch ON reviews (branch_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_admins_email ON admins (email);
CREATE INDEX IF NOT EXISTS idx_tables_branch ON tables (branch_id, table_number);
