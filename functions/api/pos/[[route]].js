const DEFAULT_POS_SETTINGS = {
  servicePercent: 12,
  serviceEnabled: true,
  taxPercent: 14,
  taxEnabled: true,
  deliveryCommissionType: 'percent',
  deliveryCommissionValue: 10,
  deliveryCommissionBase: 'total',
  managerOverrideLimit: 200,
  maxCashierDiscountPercent: 10,
  creditCustomers: [],
  promoCodes: [],
};

const DEFAULT_TABLES = Array.from({ length: 20 }, (_, i) => ({
  id: `tbl_${i + 1}`,
  code: `T${i + 1}`,
  name: i < 12 ? `صالة ${i + 1}` : i < 17 ? `تراس ${i - 11}` : `VIP ${i - 16}`,
  seats: i < 8 ? 4 : i < 14 ? 2 : i < 17 ? 6 : 8,
  area: i < 12 ? 'indoor' : i < 17 ? 'terrace' : 'vip',
  type: i < 12 ? 'عادية' : i < 17 ? 'تراس' : 'VIP',
  status: 'available',
  reservedBy: '',
  reservedAt: '',
  cleaningUntil: '',
  activeOrderId: '',
  sortOrder: i + 1,
}));

const DEFAULT_EXTRAS = [
  { id: 'ext_cheese', name: 'إضافة جبن', price: 15, appliesTo: 'all', required: false, active: true },
  { id: 'ext_sauce', name: 'إضافة صوص باربكيو', price: 10, appliesTo: 'all', required: false, active: true },
  { id: 'ext_no_onion', name: 'بدون بصل', price: 0, appliesTo: 'all', required: false, active: true },
  { id: 'ext_spicy', name: 'سبايسي', price: 0, appliesTo: 'all', required: false, active: true },
  { id: 'ext_large', name: 'حجم كبير', price: 30, appliesTo: 'all', required: false, active: true },
  { id: 'ext_light_sugar', name: 'سكر خفيف', price: 0, appliesTo: 'all', required: false, active: true },
];

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

function getDb(env) {
  return env?.DB || env?.DATABASE || env?.NIMR_DB || null;
}

function getR2(env) {
  return env?.R2 || env?.BUCKET || env?.IMAGES || env?.R2_BUCKET || env?.NIMR_IMAGES || null;
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (i < a.length ? a.charCodeAt(i) : 0) ^ (i < b.length ? b.charCodeAt(i) : 0);
  }
  return diff === 0;
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function getJwtSecret(env) {
  const envSecret =
    (typeof env?.JWT_SECRET === 'string' && env.JWT_SECRET.trim()) ||
    (typeof env?.ADMIN_API_TOKEN === 'string' && env.ADMIN_API_TOKEN.trim()) ||
    '';
  if (envSecret) return envSecret;
  const r2 = getR2(env);
  if (r2 && typeof r2.get === 'function') {
    try {
      const existing = await r2.get('.jwt_signing_key');
      if (existing) {
        const val = (await existing.text()).trim();
        if (val.length >= 32) return val;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

async function verifyJwt(token, secret) {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const valid = await crypto.subtle.verify('HMAC', key, fromBase64Url(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`));
    if (!valid) return null;
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

async function authenticateStaff(request, env) {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const configuredToken = typeof env?.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
  if (configuredToken && constantTimeEqual(token, configuredToken)) {
    return { uid: 'admin1', name: 'الإدارة', email: 'admin@elmotam.com', role: 'admin', provider: 'token' };
  }
  const secret = await getJwtSecret(env);
  const payload = await verifyJwt(token, secret);
  if (!payload || !payload.uid) return null;
  const role = String(payload.role || '').toLowerCase();
  if (role === 'customer' || role === 'guest' || !role) return null;
  return {
    uid: String(payload.uid),
    name: String(payload.name || payload.email || 'موظف'),
    email: String(payload.email || '').toLowerCase(),
    role,
    provider: String(payload.provider || 'email'),
  };
}

function isAdminUser(u) {
  return Boolean(u && (u.role === 'admin' || u.role === 'owner' || u.provider === 'token'));
}

function isOwnerUser(u) {
  return Boolean(
    u &&
      (u.role === 'owner' ||
        String(u.email || '').toLowerCase() === 'admin@elmotam.com' ||
        u.provider === 'token')
  );
}

function isHallOrOwnerUser(u) {
  if (!u) return false;
  const r = String(u.role || '').toLowerCase();
  return r === 'owner' || r === 'admin' || r === 'hall_cashier' || r === 'cashier' || u.provider === 'token';
}

function normalizeTableTypeAndArea(rawType, rawArea) {
  const val = String(rawType || rawArea || '').trim();
  if (val === 'VIP' || val.toLowerCase() === 'vip') {
    return { type: 'VIP', area: 'vip' };
  }
  if (val === 'تراس' || val.toLowerCase() === 'terrace') {
    return { type: 'تراس', area: 'terrace' };
  }
  return { type: 'عادية', area: 'indoor' };
}

async function readD1KvSettings(db) {
  const out = {};
  try {
    const info = await db.prepare('PRAGMA table_info(settings)').all();
    const cols = new Set((info?.results || []).map((r) => String(r?.name || '').toLowerCase()));
    const tableName = cols.has('key') && cols.has('value') ? 'settings' : 'app_settings';
    const res = await db.prepare(`SELECT key, value FROM ${tableName}`).all();
    for (const row of res?.results || []) {
      if (row?.key) out[String(row.key)] = row.value === null || row.value === undefined ? '' : String(row.value);
    }
  } catch {
    // ignore if settings table doesn't exist yet
  }
  return out;
}

async function upsertD1KvSettings(db, pairs, now) {
  try {
    const info = await db.prepare('PRAGMA table_info(settings)').all();
    const cols = new Set((info?.results || []).map((r) => String(r?.name || '').toLowerCase()));
    const tableName = cols.has('key') && cols.has('value') ? 'settings' : 'app_settings';
    await db
      .prepare(`CREATE TABLE IF NOT EXISTS ${tableName} (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)`)
      .run();
    for (const [key, value] of Object.entries(pairs)) {
      await db
        .prepare(
          `INSERT INTO ${tableName} (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        )
        .bind(key, String(value), now)
        .run();
    }
  } catch {
    // ignore if table write fails
  }
}

async function releaseTableAndHoldsInDb(db, tableId, orderId, now) {
  if (tableId) {
    await db
      .prepare(
        "UPDATE pos_tables SET status = 'available', active_order_id = '', cleaning_until = '', reserved_by = '', reserved_at = '', updated_at = ? WHERE id = ?"
      )
      .bind(now, String(tableId))
      .run();
  }
  if (orderId) {
    await db
      .prepare(
        "UPDATE pos_tables SET status = 'available', active_order_id = '', cleaning_until = '', reserved_by = '', reserved_at = '', updated_at = ? WHERE active_order_id = ?"
      )
      .bind(now, String(orderId))
      .run();
    try {
      await db
        .prepare("UPDATE pos_hold_logs SET released_at = ? WHERE order_id = ? AND (released_at IS NULL OR released_at = '')")
        .bind(now, String(orderId))
        .run();
    } catch {
      // ignore
    }
  }
  try {
    if (tableId) {
      await db
        .prepare(
          "UPDATE tables SET status = 'available', current_order_id = NULL, opened_at = '', cashier_email = '', updated_at = ? WHERE id = ?"
        )
        .bind(now, String(tableId))
        .run();
    }
    if (orderId) {
      await db
        .prepare(
          "UPDATE tables SET status = 'available', current_order_id = NULL, opened_at = '', cashier_email = '', updated_at = ? WHERE current_order_id = ?"
        )
        .bind(now, String(orderId))
        .run();
    }
  } catch {
    // ignore if tables table isn't created yet
  }
}

async function ensurePosSchema(db) {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS pos_tables (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, seats INTEGER NOT NULL DEFAULT 4, area TEXT NOT NULL DEFAULT 'indoor', type TEXT NOT NULL DEFAULT 'عادية', status TEXT NOT NULL DEFAULT 'available', reserved_by TEXT DEFAULT '', reserved_at TEXT DEFAULT '', cleaning_until TEXT DEFAULT '', active_order_id TEXT DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_extras (id TEXT PRIMARY KEY, name TEXT NOT NULL, price REAL NOT NULL DEFAULT 0, applies_to TEXT NOT NULL DEFAULT 'all', required INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_orders (id TEXT PRIMARY KEY, invoice_number TEXT NOT NULL, daily_seq INTEGER NOT NULL DEFAULT 1, type TEXT NOT NULL DEFAULT 'hall', status TEXT NOT NULL DEFAULT 'open', table_id TEXT DEFAULT '', table_code TEXT DEFAULT '', cashier_uid TEXT NOT NULL, cashier_name TEXT NOT NULL, opened_at TEXT NOT NULL, closed_at TEXT DEFAULT '', total REAL NOT NULL DEFAULT 0, data_json TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_void_logs (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, invoice_number TEXT NOT NULL, table_code TEXT DEFAULT '', item_name TEXT NOT NULL, price REAL NOT NULL DEFAULT 0, qty INTEGER NOT NULL DEFAULT 1, total REAL NOT NULL DEFAULT 0, reason TEXT NOT NULL, note TEXT DEFAULT '', cashier_uid TEXT NOT NULL, cashier_name TEXT NOT NULL, approved_by_manager INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_hold_logs (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, invoice_number TEXT NOT NULL, table_code TEXT DEFAULT '', item_name TEXT NOT NULL, duration_min INTEGER, cashier_uid TEXT NOT NULL, cashier_name TEXT NOT NULL, held_at TEXT NOT NULL, released_at TEXT DEFAULT '')`,
    `CREATE TABLE IF NOT EXISTS pos_discount_logs (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, invoice_number TEXT NOT NULL, discount_type TEXT NOT NULL, discount_value REAL NOT NULL, discount_amount REAL NOT NULL, promo_code TEXT DEFAULT '', reason TEXT DEFAULT '', customer_name TEXT DEFAULT '', cashier_uid TEXT NOT NULL, cashier_name TEXT NOT NULL, approved_by_manager INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_transfer_logs (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, invoice_number TEXT NOT NULL, from_table TEXT NOT NULL, to_table TEXT NOT NULL, cashier_uid TEXT NOT NULL, cashier_name TEXT NOT NULL, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_shift_closings (id TEXT PRIMARY KEY, shift_number TEXT NOT NULL, cashier_uid TEXT NOT NULL, cashier_name TEXT NOT NULL, cashier_role TEXT NOT NULL, shift_date TEXT NOT NULL, opened_at TEXT NOT NULL, closed_at TEXT NOT NULL, total_sales REAL NOT NULL DEFAULT 0, variance REAL NOT NULL DEFAULT 0, locked INTEGER NOT NULL DEFAULT 1, data_json TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_settings (id INTEGER PRIMARY KEY CHECK (id = 1), settings_json TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_shift_locks (cashier_uid TEXT PRIMARY KEY, locked INTEGER NOT NULL DEFAULT 1, last_closing_id TEXT DEFAULT '', shift_opened_at TEXT DEFAULT '', updated_at TEXT NOT NULL)`,
  ];
  for (const s of stmts) {
    await db.prepare(s).run();
  }
  try {
    await db.prepare("ALTER TABLE pos_tables ADD COLUMN type TEXT NOT NULL DEFAULT 'عادية'").run();
  } catch {
    // column already exists
  }
  try {
    await db.prepare("ALTER TABLE tables ADD COLUMN type TEXT DEFAULT 'عادية'").run();
  } catch {
    // ignore
  }
  try {
    await db.prepare("ALTER TABLE tables ADD COLUMN current_order_id TEXT DEFAULT NULL").run();
  } catch {
    // ignore
  }

  const now = new Date().toISOString();
  const tblCount = await db.prepare('SELECT COUNT(*) as cnt FROM pos_tables').first();
  if (!tblCount || Number(tblCount.cnt) === 0) {
    for (const t of DEFAULT_TABLES) {
      await db
        .prepare('INSERT OR IGNORE INTO pos_tables (id, code, name, seats, area, type, status, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(t.id, t.code, t.name, t.seats, t.area, t.type, t.status, t.sortOrder, now)
        .run();
    }
  }
  const extCount = await db.prepare('SELECT COUNT(*) as cnt FROM pos_extras').first();
  if (!extCount || Number(extCount.cnt) === 0) {
    for (const e of DEFAULT_EXTRAS) {
      await db
        .prepare('INSERT OR IGNORE INTO pos_extras (id, name, price, applies_to, required, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(e.id, e.name, e.price, e.appliesTo, e.required ? 1 : 0, e.active ? 1 : 0, now)
        .run();
    }
  }
  const cfgRow = await db.prepare('SELECT id FROM pos_settings WHERE id = 1').first();
  if (!cfgRow) {
    await db
      .prepare('INSERT INTO pos_settings (id, settings_json, updated_at) VALUES (1, ?, ?)')
      .bind(JSON.stringify(DEFAULT_POS_SETTINGS), now)
      .run();
  }
}

async function verifyManagerPassword(db, env, password) {
  const clean = String(password || '');
  if (!clean) return false;
  const envAdminPass = (
    typeof env?.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.trim()
      ? env.ADMIN_PASSWORD.trim()
      : 'Elmotam@2026'
  ).trim();
  if (constantTimeEqual(clean, 'Elmotam@2026') || constantTimeEqual(clean, envAdminPass)) return true;
  if (!db) return false;
  const hashed = await sha256Hex(clean);
  const admins = await db.prepare("SELECT password, password_hash FROM users WHERE lower(role) IN ('admin', 'owner')").all();
  for (const row of admins?.results || []) {
    if ((row.password && constantTimeEqual(hashed, String(row.password))) || (row.password_hash && constantTimeEqual(hashed, String(row.password_hash)))) {
      return true;
    }
  }
  return false;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequest(context) {
  try {
    const { request, env } = context;
    if (request.method === 'OPTIONS') return onRequestOptions();

    const authUser = await authenticateStaff(request, env);
    if (!authUser) {
      return json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' }, 401);
    }

    const db = getDb(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات غير متصلة.' }, 503);
    }
    await ensurePosSchema(db);

    const url = new URL(request.url);
    const subPath = url.pathname.replace(/^\/api\/pos\/?/, '').replace(/\/+$/, '');
    const parts = subPath ? subPath.split('/') : [];
    const now = new Date().toISOString();

    // GET /api/pos/state
    if (subPath === 'state' && request.method === 'GET') {
      const admin = isAdminUser(authUser);
      const [tablesRes, extrasRes, ordersRes, voidRes, holdRes, discountRes, transferRes, closingsRes, cfgRow, locksRes, d1Kv] = await Promise.all([
        db.prepare('SELECT * FROM pos_tables ORDER BY sort_order ASC, code ASC').all(),
        db.prepare('SELECT * FROM pos_extras ORDER BY created_at ASC').all(),
        db.prepare('SELECT * FROM pos_orders ORDER BY opened_at DESC LIMIT 600').all(),
        db.prepare('SELECT * FROM pos_void_logs ORDER BY created_at DESC LIMIT 500').all(),
        db.prepare('SELECT * FROM pos_hold_logs ORDER BY held_at DESC LIMIT 500').all(),
        db.prepare('SELECT * FROM pos_discount_logs ORDER BY created_at DESC LIMIT 500').all(),
        db.prepare('SELECT * FROM pos_transfer_logs ORDER BY created_at DESC LIMIT 500').all(),
        db.prepare('SELECT * FROM pos_shift_closings ORDER BY closed_at DESC LIMIT 300').all(),
        db.prepare('SELECT settings_json FROM pos_settings WHERE id = 1').first(),
        db.prepare('SELECT * FROM pos_shift_locks').all(),
        readD1KvSettings(db),
      ]);

      const allOrders = (ordersRes?.results || []).map((o) => {
        try { return JSON.parse(o.data_json); } catch { return null; }
      }).filter(Boolean);
      const openOrderById = new Map();
      const openOrderByTableId = new Map();
      for (const ord of allOrders) {
        if (ord.type === 'hall' && ord.status === 'open') {
          openOrderById.set(ord.id, ord);
          if (ord.tableId) openOrderByTableId.set(ord.tableId, ord);
        }
      }

      const staleResetIds = [];
      const tables = (tablesRes?.results || []).map((t) => {
        let status = t.status || 'available';
        let activeOrderId = t.active_order_id || '';
        if (status === 'cleaning' && (!t.cleaning_until || new Date(t.cleaning_until).getTime() <= Date.now())) {
          status = 'available';
        }
        // Auto-release tables stuck in occupied status when their referenced order is closed/voided/missing
        if (status === 'occupied') {
          const matchingOpen = (activeOrderId && openOrderById.get(activeOrderId)) || openOrderByTableId.get(t.id);
          if (matchingOpen) {
            activeOrderId = matchingOpen.id;
          } else {
            status = 'available';
            activeOrderId = '';
            staleResetIds.push(t.id);
          }
        }
        const { type, area } = normalizeTableTypeAndArea(t.type, t.area);
        return {
          id: t.id,
          code: t.code,
          name: t.name,
          seats: Number(t.seats) || 4,
          area,
          type,
          status,
          reservedBy: t.reserved_by || '',
          reservedAt: t.reserved_at || '',
          cleaningUntil: status === 'available' ? '' : t.cleaning_until || '',
          activeOrderId,
          sortOrder: Number(t.sort_order) || 0,
        };
      });

      if (staleResetIds.length > 0) {
        for (const sid of staleResetIds) {
          await releaseTableAndHoldsInDb(db, sid, null, now);
        }
      }

      const extras = (extrasRes?.results || []).map((e) => ({
        id: e.id,
        name: e.name,
        price: Number(e.price) || 0,
        appliesTo: e.applies_to || 'all',
        required: Boolean(e.required),
        active: e.active !== 0,
      }));

      // Strict per-cashier isolation: admin/owner sees all; each cashier sees ONLY their own work
      const orders = admin
        ? allOrders
        : authUser.role === 'delivery_cashier'
        ? allOrders.filter((o) => o.type === 'delivery' && o.cashierUid === authUser.uid)
        : authUser.role === 'hall_cashier'
        ? allOrders.filter((o) => o.type === 'hall' && o.cashierUid === authUser.uid)
        : allOrders.filter((o) => o.cashierUid === authUser.uid);

      const allClosings = (closingsRes?.results || []).map((c) => {
        try { return JSON.parse(c.data_json); } catch { return null; }
      }).filter(Boolean);
      const closings = admin ? allClosings : allClosings.filter((c) => c.cashierUid === authUser.uid);

      const shiftLocks = {};
      for (const l of locksRes?.results || []) {
        if (!admin && l.cashier_uid !== authUser.uid) continue;
        shiftLocks[l.cashier_uid] = {
          locked: Boolean(l.locked),
          lastClosingId: l.last_closing_id || '',
          shiftOpenedAt: l.shift_opened_at || '',
        };
      }

      let settings = { ...DEFAULT_POS_SETTINGS };
      if (cfgRow?.settings_json) {
        try { settings = { ...DEFAULT_POS_SETTINGS, ...JSON.parse(cfgRow.settings_json) }; } catch { /* fallback */ }
      }
      // Sync live Owner tax/service settings from D1 `settings` table
      const serviceEnabled =
        d1Kv.service_fee_enabled !== undefined
          ? d1Kv.service_fee_enabled !== '0' && d1Kv.service_fee_enabled !== 'false'
          : settings.serviceEnabled !== false;
      const taxEnabled =
        d1Kv.tax_enabled !== undefined
          ? d1Kv.tax_enabled !== '0' && d1Kv.tax_enabled !== 'false'
          : settings.taxEnabled !== false;
      const rawServicePct =
        d1Kv.service_fee_percent !== undefined ? Number(d1Kv.service_fee_percent) : Number(settings.servicePercent ?? 12);
      const rawTaxPct =
        d1Kv.tax_percent !== undefined ? Number(d1Kv.tax_percent) : Number(settings.taxPercent ?? 14);
      settings = {
        ...settings,
        serviceEnabled,
        taxEnabled,
        servicePercent: serviceEnabled ? Math.max(0, Number.isFinite(rawServicePct) ? rawServicePct : 0) : 0,
        taxPercent: taxEnabled ? Math.max(0, Number.isFinite(rawTaxPct) ? rawTaxPct : 0) : 0,
      };

      const voidLogs = (voidRes?.results || [])
        .filter((v) => admin || v.cashier_uid === authUser.uid)
        .map((v) => ({
          id: v.id,
          orderId: v.order_id,
          invoiceNumber: v.invoice_number,
          tableCode: v.table_code || '',
          itemName: v.item_name,
          price: Number(v.price) || 0,
          qty: Number(v.qty) || 1,
          total: Number(v.total) || 0,
          reason: v.reason,
          note: v.note || '',
          cashierUid: v.cashier_uid,
          cashierName: v.cashier_name,
          approvedByManager: Boolean(v.approved_by_manager),
          createdAt: v.created_at,
        }));

      const holdLogs = (holdRes?.results || [])
        .filter((h) => admin || h.cashier_uid === authUser.uid)
        .map((h) => ({
          id: h.id,
          orderId: h.order_id,
          invoiceNumber: h.invoice_number,
          tableCode: h.table_code || '',
          itemName: h.item_name,
          durationMin: h.duration_min === null ? null : Number(h.duration_min),
          cashierUid: h.cashier_uid,
          cashierName: h.cashier_name,
          heldAt: h.held_at,
          releasedAt: h.released_at || '',
        }));

      const discountLogs = (discountRes?.results || [])
        .filter((d) => admin || d.cashier_uid === authUser.uid)
        .map((d) => ({
          id: d.id,
          orderId: d.order_id,
          invoiceNumber: d.invoice_number,
          type: d.discount_type,
          value: Number(d.discount_value) || 0,
          amount: Number(d.discount_amount) || 0,
          code: d.promo_code || '',
          reason: d.reason || '',
          customerName: d.customer_name || '',
          cashierUid: d.cashier_uid,
          cashierName: d.cashier_name,
          approvedByManager: Boolean(d.approved_by_manager),
          createdAt: d.created_at,
        }));

      const transferLogs = (transferRes?.results || [])
        .filter((tr) => admin || tr.cashier_uid === authUser.uid)
        .map((tr) => ({
          id: tr.id,
          orderId: tr.order_id,
          invoiceNumber: tr.invoice_number,
          fromTable: tr.from_table,
          toTable: tr.to_table,
          cashierUid: tr.cashier_uid,
          cashierName: tr.cashier_name,
          createdAt: tr.created_at,
        }));

      return json({
        ok: true,
        success: true,
        tables,
        extras,
        orders,
        voidLogs,
        holdLogs,
        discountLogs,
        transferLogs,
        closings,
        settings,
        shiftLocks,
      });
    }

    // POST /api/pos/verify-manager
    if (subPath === 'verify-manager' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const ok = await verifyManagerPassword(db, env, body?.password);
      return json({ ok, success: ok, error: ok ? undefined : 'باسورد المدير غير صحيح' }, ok ? 200 : 403);
    }

    // POST /api/pos/tables (save/upsert table — supports up to 100 tables & Hall Cashier / Owner type edits)
    if (parts[0] === 'tables' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const id = String(body?.id || `tbl_${Date.now()}`).trim();
      const code = String(body?.code || '').trim();
      const name = String(body?.name || code).trim();
      if (!code) return json({ ok: false, error: 'رقم الطاولة مطلوب' }, 400);

      const existing = await db.prepare('SELECT * FROM pos_tables WHERE id = ?').bind(id).first();
      if (!existing) {
        const cntRow = await db.prepare('SELECT COUNT(*) as cnt FROM pos_tables').first();
        if (Number(cntRow?.cnt || 0) >= 100) {
          return json({ ok: false, error: 'الحد الأقصى لعدد الطاولات هو 100 طاولة.' }, 400);
        }
      }

      const { type, area } = normalizeTableTypeAndArea(body?.type ?? existing?.type, body?.area ?? existing?.area);
      const prevNorm = existing ? normalizeTableTypeAndArea(existing.type, existing.area) : null;
      const isChangingType = !existing || (prevNorm && prevNorm.type !== type);
      if (isChangingType && !isHallOrOwnerUser(authUser)) {
        return json({ ok: false, error: 'تحديد أو تعديل نوع الطاولة متاح لكاشير الصالة والمالك فقط.' }, 403);
      }

      const status = String(body?.status || existing?.status || 'available');
      const activeOrderId = status === 'available' ? '' : String(body?.activeOrderId ?? existing?.active_order_id ?? '');

      await db
        .prepare(
          `INSERT INTO pos_tables (id, code, name, seats, area, type, status, reserved_by, reserved_at, cleaning_until, active_order_id, sort_order, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             code=excluded.code, name=excluded.name, seats=excluded.seats, area=excluded.area, type=excluded.type,
             status=excluded.status, reserved_by=excluded.reserved_by, reserved_at=excluded.reserved_at,
             cleaning_until=excluded.cleaning_until, active_order_id=excluded.active_order_id,
             sort_order=excluded.sort_order, updated_at=excluded.updated_at`
        )
        .bind(
          id,
          code,
          name,
          Number(body?.seats ?? existing?.seats) || 4,
          area,
          type,
          status,
          String(body?.reservedBy ?? existing?.reserved_by ?? ''),
          String(body?.reservedAt ?? existing?.reserved_at ?? ''),
          status === 'available' ? '' : String(body?.cleaningUntil ?? existing?.cleaning_until ?? ''),
          activeOrderId,
          Number(body?.sortOrder ?? existing?.sort_order) || 0,
          now
        )
        .run();

      // Sync to core D1 `tables` table if present
      try {
        const tblNum = parseInt(code.replace(/[^\d]/g, ''), 10) || Number(body?.sortOrder) || 0;
        await db
          .prepare(
            `INSERT INTO tables (id, name, branch_id, table_number, seats, location, type, status, current_order_id, opened_at, cashier_email, updated_at)
             VALUES (?, ?, 'downtown', ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               name=excluded.name, table_number=excluded.table_number, seats=excluded.seats, location=excluded.location,
               type=excluded.type, status=excluded.status, current_order_id=excluded.current_order_id, updated_at=excluded.updated_at`
          )
          .bind(
            id,
            name,
            tblNum,
            Number(body?.seats ?? existing?.seats) || 4,
            area,
            type,
            status,
            status === 'available' ? null : activeOrderId || null,
            status === 'occupied' ? now : '',
            status === 'occupied' ? authUser.email : '',
            now
          )
          .run();
      } catch {
        // ignore if tables table unavailable
      }

      return json({ ok: true, success: true, id, table: { id, code, name, seats: Number(body?.seats ?? existing?.seats) || 4, area, type, status, activeOrderId } });
    }

    // DELETE /api/pos/tables/:id
    if (parts[0] === 'tables' && parts[1] && request.method === 'DELETE') {
      if (!isAdminUser(authUser)) return json({ ok: false, error: 'صلاحية الإدارة فقط' }, 403);
      const targetId = decodeURIComponent(parts[1]);
      await db.prepare('DELETE FROM pos_tables WHERE id = ?').bind(targetId).run();
      try {
        await db.prepare('DELETE FROM tables WHERE id = ?').bind(targetId).run();
      } catch {
        // ignore
      }
      return json({ ok: true, success: true });
    }

    // POST /api/pos/release-table — Manual force release for Hall Cashier & Owner/Admin
    if (subPath === 'release-table' && request.method === 'POST') {
      if (!isHallOrOwnerUser(authUser) || authUser.role === 'delivery_cashier') {
        return json({ ok: false, error: 'تحرير الطاولة متاح لكاشير الصالة والمالك فقط.' }, 403);
      }
      const body = await request.json().catch(() => ({}));
      const tableId = String(body?.tableId || body?.id || '').trim();
      if (!tableId) return json({ ok: false, error: 'معرف الطاولة مطلوب.' }, 400);

      const tbl = await db.prepare('SELECT * FROM pos_tables WHERE id = ?').bind(tableId).first();
      const activeOrdId = tbl?.active_order_id ? String(tbl.active_order_id) : '';

      // Close/void any open order linked to this table so it doesn't stay hanging
      const openRows = await db
        .prepare("SELECT id, data_json FROM pos_orders WHERE (table_id = ? OR id = ?) AND status = 'open'")
        .bind(tableId, activeOrdId)
        .all();
      for (const row of openRows?.results || []) {
        try {
          const parsed = JSON.parse(row.data_json);
          const hasValidItems = Array.isArray(parsed.items) && parsed.items.some((i) => !i.voided);
          const nextStatus = hasValidItems ? 'closed' : 'voided';
          const closedOrd = { ...parsed, status: nextStatus, closedAt: now, updatedAt: now };
          await db
            .prepare('UPDATE pos_orders SET status = ?, closed_at = ?, data_json = ?, updated_at = ? WHERE id = ?')
            .bind(nextStatus, now, JSON.stringify(closedOrd), now, row.id)
            .run();
          await releaseTableAndHoldsInDb(db, tableId, row.id, now);
        } catch {
          // fallback
        }
      }

      await releaseTableAndHoldsInDb(db, tableId, activeOrdId || null, now);
      return json({ ok: true, success: true, tableId, status: 'available', message: 'تم تحرير الطاولة بنجاح.' });
    }

    // POST /api/pos/extras
    if (parts[0] === 'extras' && request.method === 'POST') {
      if (!isAdminUser(authUser)) return json({ ok: false, error: 'صلاحية الإدارة فقط' }, 403);
      const body = await request.json().catch(() => ({}));
      const id = String(body?.id || `ext_${Date.now()}`).trim();
      const name = String(body?.name || '').trim();
      if (!name) return json({ ok: false, error: 'اسم الإضافة مطلوب' }, 400);
      await db
        .prepare(
          `INSERT INTO pos_extras (id, name, price, applies_to, required, active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name=excluded.name, price=excluded.price, applies_to=excluded.applies_to, required=excluded.required, active=excluded.active`
        )
        .bind(id, name, Number(body?.price) || 0, String(body?.appliesTo || 'all'), body?.required ? 1 : 0, body?.active === false ? 0 : 1, now)
        .run();
      return json({ ok: true, success: true, id });
    }

    // DELETE /api/pos/extras/:id
    if (parts[0] === 'extras' && parts[1] && request.method === 'DELETE') {
      if (!isAdminUser(authUser)) return json({ ok: false, error: 'صلاحية الإدارة فقط' }, 403);
      await db.prepare('DELETE FROM pos_extras WHERE id = ?').bind(decodeURIComponent(parts[1])).run();
      return json({ ok: true, success: true });
    }

    // POST /api/pos/settings
    if (subPath === 'settings' && request.method === 'POST') {
      if (!isAdminUser(authUser)) return json({ ok: false, error: 'صلاحية الإدارة فقط' }, 403);
      const body = await request.json().catch(() => ({}));
      const existingRow = await db.prepare('SELECT settings_json FROM pos_settings WHERE id = 1').first();
      let existingSettings = { ...DEFAULT_POS_SETTINGS };
      if (existingRow?.settings_json) {
        try { existingSettings = { ...DEFAULT_POS_SETTINGS, ...JSON.parse(existingRow.settings_json) }; } catch { /* ignore */ }
      }
      const touchesTaxOrService =
        body?.servicePercent !== undefined ||
        body?.serviceEnabled !== undefined ||
        body?.taxPercent !== undefined ||
        body?.taxEnabled !== undefined;
      if (touchesTaxOrService && !isOwnerUser(authUser)) {
        return json({ ok: false, error: 'تعديل الضرائب ورسوم الخدمة متاح للمالك فقط.' }, 403);
      }

      const merged = { ...existingSettings, ...body };
      await db
        .prepare('INSERT INTO pos_settings (id, settings_json, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET settings_json=excluded.settings_json, updated_at=excluded.updated_at')
        .bind(JSON.stringify(merged), now)
        .run();

      if (touchesTaxOrService) {
        const kvUpdates = {};
        if (body?.servicePercent !== undefined) kvUpdates.service_fee_percent = String(Math.max(0, Number(body.servicePercent) || 0));
        if (body?.serviceEnabled !== undefined) kvUpdates.service_fee_enabled = body.serviceEnabled ? '1' : '0';
        if (body?.taxPercent !== undefined) kvUpdates.tax_percent = String(Math.max(0, Number(body.taxPercent) || 0));
        if (body?.taxEnabled !== undefined) kvUpdates.tax_enabled = body.taxEnabled ? '1' : '0';
        await upsertD1KvSettings(db, kvUpdates, now);
      }
      return json({ ok: true, success: true, settings: merged });
    }

    // POST /api/pos/close-order — Close order, release table to available, clear holds
    if (subPath === 'close-order' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const rawOrder = body?.order || null;
      const orderId = String(body?.orderId || rawOrder?.id || '').trim();
      if (!orderId) return json({ ok: false, error: 'معرف الأوردر مطلوب.' }, 400);

      const existingRow = await db.prepare('SELECT * FROM pos_orders WHERE id = ?').bind(orderId).first();
      let baseOrder = rawOrder;
      if (!baseOrder && existingRow?.data_json) {
        try { baseOrder = JSON.parse(existingRow.data_json); } catch { baseOrder = null; }
      }
      if (!baseOrder) return json({ ok: false, error: 'الأوردر غير موجود.' }, 404);

      if (!isAdminUser(authUser) && existingRow?.cashier_uid && existingRow.cashier_uid !== authUser.uid) {
        return json({ ok: false, error: 'ممنوع إغلاق أوردر خاص بكاشير آخر.' }, 403);
      }

      const closedOrder = {
        ...baseOrder,
        payments: body?.payments || baseOrder.payments || [],
        paidBills: body?.paidBills || baseOrder.paidBills || {},
        status: 'closed',
        closedAt: baseOrder.closedAt || now,
        updatedAt: now,
      };
      await db
        .prepare(
          `INSERT INTO pos_orders (id, invoice_number, daily_seq, type, status, table_id, table_code, cashier_uid, cashier_name, opened_at, closed_at, total, data_json, updated_at)
           VALUES (?, ?, ?, ?, 'closed', ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             status='closed', closed_at=excluded.closed_at, total=excluded.total, data_json=excluded.data_json, updated_at=excluded.updated_at`
        )
        .bind(
          String(closedOrder.id),
          String(closedOrder.invoiceNumber || '#1'),
          Number(closedOrder.dailySeq) || 1,
          String(closedOrder.type || 'hall'),
          String(closedOrder.tableId || ''),
          String(closedOrder.tableCode || ''),
          String(closedOrder.cashierUid || authUser.uid),
          String(closedOrder.cashierName || authUser.name),
          String(closedOrder.openedAt || now),
          String(closedOrder.closedAt),
          Number(closedOrder.total) || 0,
          JSON.stringify(closedOrder),
          now
        )
        .run();

      const tableId = String(closedOrder.tableId || existingRow?.table_id || '');
      await releaseTableAndHoldsInDb(db, tableId, orderId, now);
      return json({ ok: true, success: true, order: closedOrder, releasedTableId: tableId });
    }

    // POST /api/pos/cancel-order — Cancel / void whole order, reset table to available, clear holds
    if (subPath === 'cancel-order' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const rawOrder = body?.order || null;
      const orderId = String(body?.orderId || rawOrder?.id || '').trim();
      if (!orderId) return json({ ok: false, error: 'معرف الأوردر مطلوب.' }, 400);

      const existingRow = await db.prepare('SELECT * FROM pos_orders WHERE id = ?').bind(orderId).first();
      let baseOrder = rawOrder;
      if (!baseOrder && existingRow?.data_json) {
        try { baseOrder = JSON.parse(existingRow.data_json); } catch { baseOrder = null; }
      }
      if (!baseOrder) return json({ ok: false, error: 'الأوردر غير موجود.' }, 404);

      if (!isAdminUser(authUser) && existingRow?.cashier_uid && existingRow.cashier_uid !== authUser.uid) {
        return json({ ok: false, error: 'ممنوع إلغاء أوردر خاص بكاشير آخر.' }, 403);
      }

      const nextStatus = body?.status === 'cancelled' ? 'cancelled' : 'voided';
      const cancelledOrder = {
        ...baseOrder,
        status: nextStatus,
        closedAt: baseOrder.closedAt || now,
        updatedAt: now,
      };
      await db
        .prepare(
          `INSERT INTO pos_orders (id, invoice_number, daily_seq, type, status, table_id, table_code, cashier_uid, cashier_name, opened_at, closed_at, total, data_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             status=excluded.status, closed_at=excluded.closed_at, total=excluded.total, data_json=excluded.data_json, updated_at=excluded.updated_at`
        )
        .bind(
          String(cancelledOrder.id),
          String(cancelledOrder.invoiceNumber || '#1'),
          Number(cancelledOrder.dailySeq) || 1,
          String(cancelledOrder.type || 'hall'),
          nextStatus,
          String(cancelledOrder.tableId || ''),
          String(cancelledOrder.tableCode || ''),
          String(cancelledOrder.cashierUid || authUser.uid),
          String(cancelledOrder.cashierName || authUser.name),
          String(cancelledOrder.openedAt || now),
          String(cancelledOrder.closedAt),
          Number(cancelledOrder.total) || 0,
          JSON.stringify(cancelledOrder),
          now
        )
        .run();

      const tableId = String(cancelledOrder.tableId || existingRow?.table_id || '');
      await releaseTableAndHoldsInDb(db, tableId, orderId, now);
      return json({ ok: true, success: true, order: cancelledOrder, releasedTableId: tableId });
    }

    // POST /api/pos/orders
    if (parts[0] === 'orders' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const order = body?.order || body;
      if (!order || !order.id) return json({ ok: false, error: 'بيانات الأوردر ناقصة' }, 400);

      // Enforce shift lock & ownership for non-admin cashiers
      if (!isAdminUser(authUser)) {
        const existingRow = await db.prepare('SELECT cashier_uid FROM pos_orders WHERE id = ?').bind(String(order.id)).first();
        if (existingRow && existingRow.cashier_uid && existingRow.cashier_uid !== authUser.uid) {
          return json({ ok: false, error: 'ممنوع تعديل أوردر خاص بكاشير آخر.' }, 403);
        }
        if (body?.isNew || !existingRow) {
          const lockRow = await db.prepare('SELECT locked FROM pos_shift_locks WHERE cashier_uid = ?').bind(authUser.uid).first();
          if (lockRow && Number(lockRow.locked) === 1) {
            return json({ ok: false, error: 'تم تقفيل الشيفت الخاص بك. انتظر فتح شيفت جديد من الإدارة.' }, 403);
          }
        }
        if (authUser.role === 'hall_cashier' && String(order.type || 'hall') !== 'hall') {
          return json({ ok: false, error: 'كاشير الصالة لا يمكنه إنشاء أوردرات دليفري.' }, 403);
        }
        if (authUser.role === 'delivery_cashier' && String(order.type || 'delivery') !== 'delivery') {
          return json({ ok: false, error: 'كاشير الدليفري لا يمكنه إنشاء أوردرات صالة.' }, 403);
        }
      }

      const nextOrder = {
        ...order,
        cashierUid: !isAdminUser(authUser) ? authUser.uid : String(order.cashierUid || authUser.uid),
        cashierName: !isAdminUser(authUser) ? String(order.cashierName || authUser.name) : String(order.cashierName || authUser.name),
        updatedAt: now,
      };
      await db
        .prepare(
          `INSERT INTO pos_orders (id, invoice_number, daily_seq, type, status, table_id, table_code, cashier_uid, cashier_name, opened_at, closed_at, total, data_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             status=excluded.status, table_id=excluded.table_id, table_code=excluded.table_code,
             closed_at=excluded.closed_at, total=excluded.total, data_json=excluded.data_json, updated_at=excluded.updated_at`
        )
        .bind(
          String(nextOrder.id),
          String(nextOrder.invoiceNumber || '#1'),
          Number(nextOrder.dailySeq) || 1,
          String(nextOrder.type || 'hall'),
          String(nextOrder.status || 'open'),
          String(nextOrder.tableId || ''),
          String(nextOrder.tableCode || ''),
          String(nextOrder.cashierUid || authUser.uid),
          String(nextOrder.cashierName || authUser.name),
          String(nextOrder.openedAt || now),
          String(nextOrder.closedAt || ''),
          Number(nextOrder.total) || 0,
          JSON.stringify(nextOrder),
          now
        )
        .run();

      const st = String(nextOrder.status || 'open').toLowerCase();
      if (st === 'closed' || st === 'voided' || st === 'cancelled' || st === 'paid') {
        await releaseTableAndHoldsInDb(db, nextOrder.tableId, nextOrder.id, now);
      } else if (nextOrder.type === 'hall' && nextOrder.tableId && st === 'open') {
        await db
          .prepare("UPDATE pos_tables SET status = 'occupied', active_order_id = ?, cleaning_until = '', updated_at = ? WHERE id = ?")
          .bind(String(nextOrder.id), now, String(nextOrder.tableId))
          .run();
        try {
          await db
            .prepare("UPDATE tables SET status = 'occupied', current_order_id = ?, opened_at = COALESCE(NULLIF(opened_at,''), ?), updated_at = ? WHERE id = ?")
            .bind(String(nextOrder.id), String(nextOrder.openedAt || now), now, String(nextOrder.tableId))
            .run();
        } catch {
          // ignore
        }
      }

      return json({ ok: true, success: true, order: nextOrder });
    }

    // POST /api/pos/void
    if (subPath === 'void' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const totalAmt = Number(body?.total) || 0;
      const limit = DEFAULT_POS_SETTINGS.managerOverrideLimit;
      let approved = Boolean(isAdminUser(authUser));
      if (totalAmt >= limit && !approved) {
        approved = await verifyManagerPassword(db, env, body?.managerPassword);
        if (!approved) {
          return json({ ok: false, error: `الفويد بقيمة ${limit}ج أو أكثر يتطلب باسورد المدير.` }, 403);
        }
      }
      const id = `void_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
      await db
        .prepare(
          `INSERT INTO pos_void_logs (id, order_id, invoice_number, table_code, item_name, price, qty, total, reason, note, cashier_uid, cashier_name, approved_by_manager, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          String(body?.orderId || ''),
          String(body?.invoiceNumber || ''),
          String(body?.tableCode || ''),
          String(body?.itemName || ''),
          Number(body?.price) || 0,
          Number(body?.qty) || 1,
          totalAmt,
          String(body?.reason || 'غيره'),
          String(body?.note || ''),
          authUser.uid,
          authUser.name,
          approved ? 1 : 0,
          now
        )
        .run();
      return json({ ok: true, success: true, id, approvedByManager: approved });
    }

    // POST /api/pos/hold
    if (subPath === 'hold' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      if (body?.action === 'release' && body?.id) {
        await db.prepare('UPDATE pos_hold_logs SET released_at = ? WHERE id = ?').bind(now, String(body.id)).run();
        return json({ ok: true, success: true });
      }
      const id = `hold_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
      await db
        .prepare(
          `INSERT INTO pos_hold_logs (id, order_id, invoice_number, table_code, item_name, duration_min, cashier_uid, cashier_name, held_at, released_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '')`
        )
        .bind(
          id,
          String(body?.orderId || ''),
          String(body?.invoiceNumber || ''),
          String(body?.tableCode || ''),
          String(body?.itemName || ''),
          body?.durationMin === null || body?.durationMin === undefined ? null : Number(body.durationMin),
          authUser.uid,
          authUser.name,
          now
        )
        .run();
      return json({ ok: true, success: true, id });
    }

    // POST /api/pos/discount
    if (subPath === 'discount' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const isPercent = body?.type === 'percent';
      const val = Number(body?.value) || 0;
      const pctEquivalent = isPercent ? val : Number(body?.percentEquivalent) || 0;
      let approved = Boolean(isAdminUser(authUser));
      if (pctEquivalent > 10 && !approved) {
        approved = await verifyManagerPassword(db, env, body?.managerPassword);
        if (!approved) {
          return json({ ok: false, error: 'الخصم أكثر من 10% يتطلب باسورد المدير.' }, 403);
        }
      }
      const id = `disc_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
      await db
        .prepare(
          `INSERT INTO pos_discount_logs (id, order_id, invoice_number, discount_type, discount_value, discount_amount, promo_code, reason, customer_name, cashier_uid, cashier_name, approved_by_manager, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          String(body?.orderId || ''),
          String(body?.invoiceNumber || ''),
          String(body?.type || 'percent'),
          val,
          Number(body?.amount) || 0,
          String(body?.code || ''),
          String(body?.reason || ''),
          String(body?.customerName || ''),
          authUser.uid,
          authUser.name,
          approved ? 1 : 0,
          now
        )
        .run();
      return json({ ok: true, success: true, id, approvedByManager: approved });
    }

    // POST /api/pos/transfer
    if (subPath === 'transfer' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const id = `trf_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
      await db
        .prepare(
          `INSERT INTO pos_transfer_logs (id, order_id, invoice_number, from_table, to_table, cashier_uid, cashier_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(id, String(body?.orderId || ''), String(body?.invoiceNumber || ''), String(body?.fromTable || ''), String(body?.toTable || ''), authUser.uid, authUser.name, now)
        .run();
      return json({ ok: true, success: true, id });
    }

    // POST /api/pos/closings
    if (parts[0] === 'closings' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const closing = body?.closing || body;
      const id = String(closing?.id || `cls_${Date.now()}`).trim();
      const record = { ...closing, id, locked: true, closedAt: closing?.closedAt || now };
      await db
        .prepare(
          `INSERT INTO pos_shift_closings (id, shift_number, cashier_uid, cashier_name, cashier_role, shift_date, opened_at, closed_at, total_sales, variance, locked, data_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .bind(
          id,
          String(record.shiftNumber || 'S-1'),
          String(record.cashierUid || authUser.uid),
          String(record.cashierName || authUser.name),
          String(record.cashierRole || authUser.role),
          String(record.date || now.slice(0, 10)),
          String(record.openedAt || now),
          String(record.closedAt),
          Number(record.totalSales) || 0,
          Number(record.variance) || 0,
          JSON.stringify(record)
        )
        .run();

      // Lock cashier until admin opens a new shift
      await db
        .prepare(
          `INSERT INTO pos_shift_locks (cashier_uid, locked, last_closing_id, shift_opened_at, updated_at)
           VALUES (?, 1, ?, '', ?)
           ON CONFLICT(cashier_uid) DO UPDATE SET locked=1, last_closing_id=excluded.last_closing_id, updated_at=excluded.updated_at`
        )
        .bind(String(record.cashierUid || authUser.uid), id, now)
        .run();

      return json({ ok: true, success: true, closing: record }, 201);
    }

    // POST /api/pos/unlock-shift
    if (subPath === 'unlock-shift' && request.method === 'POST') {
      if (!isAdminUser(authUser)) return json({ ok: false, error: 'صلاحية الإدارة فقط' }, 403);
      const body = await request.json().catch(() => ({}));
      const targetUid = String(body?.cashierUid || '').trim();
      if (!targetUid) return json({ ok: false, error: 'معرف الكاشير مطلوب' }, 400);
      await db
        .prepare(
          `INSERT INTO pos_shift_locks (cashier_uid, locked, last_closing_id, shift_opened_at, updated_at)
           VALUES (?, 0, '', ?, ?)
           ON CONFLICT(cashier_uid) DO UPDATE SET locked=0, shift_opened_at=excluded.shift_opened_at, updated_at=excluded.updated_at`
        )
        .bind(targetUid, now, now)
        .run();
      return json({ ok: true, success: true, message: 'تم فتح شيفت جديد للكاشير بنجاح' });
    }

    return json({ ok: false, success: false, error: 'POS endpoint not found' }, 404);
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ في خادم الكاشير.' }, 500);
  }
}
