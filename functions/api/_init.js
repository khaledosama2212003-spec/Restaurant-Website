// Automatic idempotent D1 schema initializer (CREATE TABLE IF NOT EXISTS & additive ALTER TABLE only — never deletes data)

export const DEFAULT_SETTINGS_MAP = {
  whatsapp_number: '01034285561',
  restaurant_name: 'مطعم النمر',
  restaurant_address: '',
  restaurant_phone: '12554',
  logo_url: '',
  delivery_fee: '25',
  min_order: '0',
  restaurant_commission_percent: '10',
  payment_gateway_active: 'manual',
  working_hours: '11:00 - 02:00',
  service_fee_percent: '12',
  service_fee_enabled: '1',
  tax_percent: '14',
  tax_enabled: '1',
};

const CORE_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT,
    email TEXT UNIQUE,
    password TEXT,
    role TEXT,
    permissions TEXT,
    branch TEXT,
    active INTEGER DEFAULT 1,
    created_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS products (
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
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name_ar TEXT,
    name_en TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS tables (
    id TEXT PRIMARY KEY,
    name TEXT,
    branch_id TEXT DEFAULT 'downtown',
    table_number INTEGER,
    seats INTEGER DEFAULT 4,
    location TEXT DEFAULT 'indoor',
    type TEXT DEFAULT 'عادية',
    status TEXT DEFAULT 'available',
    current_order_id TEXT DEFAULT NULL,
    opened_at TEXT,
    cashier_email TEXT,
    updated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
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
  )`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT,
    product_name TEXT,
    qty INTEGER,
    price REAL,
    extras TEXT,
    note TEXT,
    status TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS voids (
    id TEXT PRIMARY KEY,
    order_id TEXT,
    product_name TEXT,
    price REAL,
    reason TEXT,
    note TEXT,
    cashier_email TEXT,
    created_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS closings (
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
  )`,
];

let initPromise = null;
let initDbRef = null;
let settingsKvTableCache = null;

export function getDbBinding(env) {
  return env?.DB || env?.DATABASE || env?.NIMR_DB || null;
}

async function getTableColumns(db, tableName) {
  try {
    const res = await db.prepare(`PRAGMA table_info(${tableName})`).all();
    return new Set((res?.results || []).map((r) => String(r?.name || '').toLowerCase()).filter(Boolean));
  } catch {
    return new Set();
  }
}

async function ensureColumns(db, tableName, additions) {
  const existing = await getTableColumns(db, tableName);
  if (existing.size === 0) return;
  for (const [col, def] of additions) {
    if (!existing.has(col.toLowerCase())) {
      try {
        await db.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${col} ${def}`).run();
      } catch {
        // ignore if added concurrently or unsupported
      }
    }
  }
}

async function resolveAndInitSettingsKvTable(db) {
  const settingsCols = await getTableColumns(db, 'settings');
  const now = new Date().toISOString();

  // Case 1: `settings` table does not exist yet -> create exact requested key/value table
  if (settingsCols.size === 0) {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT,
          updated_at TEXT
        )`
      )
      .run();
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS_MAP)) {
      await db
        .prepare('INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)')
        .bind(key, String(value), now)
        .run();
    }
    return { kvTable: 'settings', hasLegacySettingsRow: false };
  }

  // Case 2: `settings` already has key/value schema
  if (settingsCols.has('key') && settingsCols.has('value')) {
    await ensureColumns(db, 'settings', [['updated_at', 'TEXT']]);
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS_MAP)) {
      await db
        .prepare('INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)')
        .bind(key, String(value), now)
        .run();
    }
    return { kvTable: 'settings', hasLegacySettingsRow: false };
  }

  // Case 3: Legacy `settings` table (id = 1 schema from old schema.sql) exists — NEVER destroy it!
  // Create companion key/value table `app_settings` and seed it from legacy row if present.
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at TEXT
      )`
    )
    .run();

  const seed = { ...DEFAULT_SETTINGS_MAP };
  try {
    const legacy = await db.prepare('SELECT * FROM settings WHERE id = 1').first();
    if (legacy) {
      if (legacy.restaurant_name) seed.restaurant_name = String(legacy.restaurant_name);
      if (legacy.address) seed.restaurant_address = String(legacy.address);
      if (legacy.hotline) seed.restaurant_phone = String(legacy.hotline);
      if (legacy.whatsapp_number) seed.whatsapp_number = String(legacy.whatsapp_number);
      if (legacy.logo_url) seed.logo_url = String(legacy.logo_url);
    }
  } catch {
    // ignore legacy read issue
  }

  for (const [key, value] of Object.entries(seed)) {
    await db
      .prepare('INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)')
      .bind(key, String(value), now)
      .run();
  }
  return { kvTable: 'app_settings', hasLegacySettingsRow: true };
}

export async function getSettingsKvInfo(db) {
  await ensureCoreSchema(db);
  return settingsKvTableCache || { kvTable: 'settings', hasLegacySettingsRow: false };
}

export async function ensureCoreSchema(db, force = false) {
  if (!db || typeof db.prepare !== 'function') return false;
  if (!force && initPromise && initDbRef === db) {
    return initPromise;
  }
  initDbRef = db;
  initPromise = (async () => {
    for (const sql of CORE_SCHEMA_STATEMENTS) {
      await db.prepare(sql).run();
    }

    // Additive column upgrades for pre-existing legacy D1 databases (never drops data)
    await ensureColumns(db, 'users', [
      ['name', 'TEXT'],
      ['password', 'TEXT'],
      ['password_hash', 'TEXT'],
      ['password_salt', "TEXT DEFAULT ''"],
      ['display_name', 'TEXT'],
      ['display_name_set', 'INTEGER DEFAULT 1'],
      ['role', "TEXT DEFAULT 'cashier'"],
      ['permissions', "TEXT DEFAULT '{}'"],
      ['branch', 'TEXT'],
      ['branch_id', "TEXT DEFAULT ''"],
      ['provider', "TEXT DEFAULT 'email'"],
      ['active', 'INTEGER DEFAULT 1'],
      ['verified', 'INTEGER DEFAULT 1'],
      ['status', "TEXT DEFAULT 'active'"],
      ['email_verified', 'INTEGER DEFAULT 1'],
      ['created_at', 'TEXT'],
    ]);
    await ensureColumns(db, 'products', [
      ['name_ar', 'TEXT'],
      ['name_en', 'TEXT'],
      ['desc_ar', 'TEXT'],
      ['desc_en', 'TEXT'],
      ['price', 'REAL DEFAULT 0'],
      ['cost', 'REAL'],
      ['unit', 'TEXT'],
      ['category', 'TEXT'],
      ['image', 'TEXT'],
      ['stock_quantity', 'INTEGER DEFAULT -1'],
      ['active', 'INTEGER DEFAULT 1'],
      ['is_available', 'INTEGER DEFAULT 1'],
      ['pinned_best_seller', 'INTEGER DEFAULT 0'],
      ['bogo_offer', 'INTEGER DEFAULT 0'],
      ['updated_at', 'TEXT'],
    ]);
    await ensureColumns(db, 'tables', [
      ['name', 'TEXT'],
      ['branch_id', "TEXT DEFAULT 'downtown'"],
      ['table_number', 'INTEGER'],
      ['seats', 'INTEGER DEFAULT 4'],
      ['location', "TEXT DEFAULT 'indoor'"],
      ['type', "TEXT DEFAULT 'عادية'"],
      ['status', "TEXT DEFAULT 'available'"],
      ['current_order_id', 'TEXT DEFAULT NULL'],
      ['opened_at', 'TEXT'],
      ['cashier_email', 'TEXT'],
      ['updated_at', 'TEXT'],
    ]);
    await ensureColumns(db, 'orders', [
      ['order_number', 'INTEGER'],
      ['table_id', 'TEXT'],
      ['type', 'TEXT'],
      ['cashier_email', 'TEXT'],
      ['cashier_role', 'TEXT'],
      ['customer_name', 'TEXT'],
      ['customer_phone', 'TEXT'],
      ['address', 'TEXT'],
      ['total', 'REAL DEFAULT 0'],
      ['discount', 'REAL DEFAULT 0'],
      ['status', 'TEXT'],
      ['payment_method', 'TEXT'],
      ['created_at', 'TEXT'],
      ['closed_at', 'TEXT'],
    ]);

    settingsKvTableCache = await resolveAndInitSettingsKvTable(db);
    return true;
  })().catch((err) => {
    initPromise = null;
    initDbRef = null;
    throw err;
  });
  return initPromise;
}
