-- Cloudflare D1 Schema for Al-Nimr Restaurant (nimr_db)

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
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  password_salt TEXT,
  name TEXT NOT NULL,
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
  written_address TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  items_json TEXT NOT NULL,
  subtotal REAL NOT NULL,
  delivery_fee REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_admins_email ON admins (email);
