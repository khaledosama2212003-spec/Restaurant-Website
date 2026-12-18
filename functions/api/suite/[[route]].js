// Standalone Cloudflare Pages Function for Comprehensive Restaurant Suite (/api/suite/*)
// Zero imports, D1-backed, JSON-only responses, parameterized SQL.

const DEFAULT_SUITE_SETTINGS = {
  restaurantName: 'مطعم النمر',
  logoUrl: '',
  whatsappSupport: '01034285561',
  whatsappReportPhone: '01034285561',
  whatsappReportTime: '23:59',
  whatsappReportEnabled: true,
  lastReportDate: '',
  lastBackupDate: '',
  instapayHandle: 'alnimr@instapay',
  vodafoneCashNumber: '01034285561',
  qrBaseUrl: 'https://alnimr-restaurant.pages.dev',
  installmentMinTotal: 1000,
  loyaltyPointsPer100: 10,
  loyaltyValuePer100Pts: 50,
};

let suiteSchemaReady = false;

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function base64UrlDecode(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function getJwtSecret(env) {
  if (env.JWT_SECRET && String(env.JWT_SECRET).trim()) return String(env.JWT_SECRET).trim();
  if (env.ADMIN_API_TOKEN && String(env.ADMIN_API_TOKEN).trim()) return String(env.ADMIN_API_TOKEN).trim();
  const bucket = env.R2 || env.R2_BUCKET || env.IMAGES_BUCKET;
  if (bucket && typeof bucket.get === 'function') {
    try {
      const obj = await bucket.get('.jwt_signing_key');
      if (obj) {
        const txt = (await obj.text()).trim();
        if (txt) return txt;
      }
    } catch {
      // ignore
    }
  }
  return 'nimr-restaurant-fallback-dev-secret-change-in-env';
}

async function verifyJwt(token, secret) {
  if (!token || !secret) return null;
  const parts = String(token).split('.');
  if (parts.length !== 3) return null;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigOk = await crypto.subtle.verify(
      'HMAC',
      key,
      base64UrlDecode(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
    if (!sigOk) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

async function authenticate(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  if (env.ADMIN_API_TOKEN && token === String(env.ADMIN_API_TOKEN).trim()) {
    return { uid: 'admin1', email: 'admin@elmotam.com', name: 'خالد النمر (المالك)', role: 'owner', provider: 'token' };
  }
  const secret = await getJwtSecret(env);
  return await verifyJwt(token, secret);
}

function isStaff(u) {
  if (!u) return false;
  const r = String(u.role || '').toLowerCase();
  return Boolean(r && r !== 'customer' && r !== 'guest');
}

function isAdmin(u) {
  if (!u) return false;
  const r = String(u.role || '').toLowerCase();
  return r === 'admin' || r === 'owner' || u.provider === 'token';
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function safeJsonParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

async function ensureSchema(db) {
  if (suiteSchemaReady) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS suite_coupons (id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, type TEXT NOT NULL DEFAULT 'percent', value REAL NOT NULL DEFAULT 0, max_discount REAL NOT NULL DEFAULT 0, expires_at TEXT DEFAULT '', max_uses INTEGER NOT NULL DEFAULT 100, used_count INTEGER NOT NULL DEFAULT 0, total_saved REAL NOT NULL DEFAULT 0, scope TEXT NOT NULL DEFAULT 'both', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_loyalty_accounts (phone TEXT PRIMARY KEY, name TEXT DEFAULT '', birthday TEXT DEFAULT '', points INTEGER NOT NULL DEFAULT 0, total_spent REAL NOT NULL DEFAULT 0, last_birthday_year INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_loyalty_logs (id TEXT PRIMARY KEY, phone TEXT NOT NULL, type TEXT NOT NULL, points INTEGER NOT NULL, amount_egp REAL NOT NULL DEFAULT 0, note TEXT DEFAULT '', created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_inventory_items (id TEXT PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'kg', qty REAL NOT NULL DEFAULT 0, min_qty REAL NOT NULL DEFAULT 5, cost_price REAL NOT NULL DEFAULT 0, branch_id TEXT DEFAULT 'main', consumed_qty REAL NOT NULL DEFAULT 0, waste_qty REAL NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_recipes (product_id TEXT PRIMARY KEY, product_name TEXT DEFAULT '', ingredients_json TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_suppliers (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT DEFAULT '', materials TEXT DEFAULT '', total_due REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_purchase_invoices (id TEXT PRIMARY KEY, supplier_id TEXT NOT NULL, supplier_name TEXT DEFAULT '', items_json TEXT NOT NULL, total REAL NOT NULL DEFAULT 0, paid REAL NOT NULL DEFAULT 0, invoice_date TEXT NOT NULL, notes TEXT DEFAULT '', created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_employees (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'كاشير', phone TEXT DEFAULT '', monthly_salary REAL NOT NULL DEFAULT 0, hire_date TEXT DEFAULT '', shift_start TEXT DEFAULT '10:00', branch_id TEXT DEFAULT 'main', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_attendance (id TEXT PRIMARY KEY, employee_id TEXT NOT NULL, employee_name TEXT DEFAULT '', work_date TEXT NOT NULL, clock_in TEXT DEFAULT '', clock_out TEXT DEFAULT '', late_minutes INTEGER NOT NULL DEFAULT 0, hours_worked REAL NOT NULL DEFAULT 0, status TEXT DEFAULT 'present', overtime_egp REAL NOT NULL DEFAULT 0, deduction_egp REAL NOT NULL DEFAULT 0, notes TEXT DEFAULT '')`,
    `CREATE TABLE IF NOT EXISTS suite_reviews (id TEXT PRIMARY KEY, order_id TEXT DEFAULT '', invoice_number TEXT DEFAULT '', customer_name TEXT DEFAULT '', customer_phone TEXT DEFAULT '', food_rating INTEGER NOT NULL DEFAULT 5, service_rating INTEGER NOT NULL DEFAULT 5, speed_rating INTEGER NOT NULL DEFAULT 5, avg_rating REAL NOT NULL DEFAULT 5, note TEXT DEFAULT '', alert_sent INTEGER NOT NULL DEFAULT 0, branch_id TEXT DEFAULT 'main', created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_branches (id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT DEFAULT '', phone TEXT DEFAULT '', manager_name TEXT DEFAULT '', manager_email TEXT DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_reservations (id TEXT PRIMARY KEY, code TEXT NOT NULL, table_id TEXT DEFAULT '', table_code TEXT DEFAULT '', branch_id TEXT DEFAULT 'main', res_date TEXT NOT NULL, res_time TEXT NOT NULL, guests INTEGER NOT NULL DEFAULT 2, customer_name TEXT NOT NULL, customer_phone TEXT NOT NULL, occasion TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', notes TEXT DEFAULT '', whatsapp_reminded INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_credit_installments (id TEXT PRIMARY KEY, order_id TEXT DEFAULT '', invoice_number TEXT NOT NULL, customer_name TEXT NOT NULL, customer_phone TEXT DEFAULT '', total REAL NOT NULL, paid_today REAL NOT NULL, due_later REAL NOT NULL, due_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_backups (id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'auto', summary_json TEXT NOT NULL, data_json TEXT NOT NULL, created_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS suite_settings (id INTEGER PRIMARY KEY CHECK (id = 1), settings_json TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_tables (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, seats INTEGER NOT NULL DEFAULT 4, area TEXT NOT NULL DEFAULT 'indoor', status TEXT NOT NULL DEFAULT 'available', reserved_by TEXT DEFAULT '', reserved_at TEXT DEFAULT '', cleaning_until TEXT DEFAULT '', active_order_id TEXT DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS pos_orders (id TEXT PRIMARY KEY, invoice_number TEXT NOT NULL, daily_seq INTEGER NOT NULL DEFAULT 1, type TEXT NOT NULL DEFAULT 'hall', status TEXT NOT NULL DEFAULT 'open', table_id TEXT DEFAULT '', table_code TEXT DEFAULT '', cashier_uid TEXT NOT NULL, cashier_name TEXT NOT NULL, opened_at TEXT NOT NULL, closed_at TEXT DEFAULT '', total REAL NOT NULL DEFAULT 0, data_json TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  ];
  for (const s of stmts) {
    try { await db.prepare(s).run(); } catch { /* ignore */ }
  }

  const now = new Date().toISOString();
  // Seed default coupons if empty
  try {
    const cCount = await db.prepare('SELECT COUNT(*) as c FROM suite_coupons').first();
    if (!cCount || Number(cCount.c) === 0) {
      await db.prepare(
        `INSERT OR IGNORE INTO suite_coupons (id, code, type, value, max_discount, expires_at, max_uses, used_count, total_saved, scope, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 1, ?)`
      ).bind('cpn_elmotam10', 'ELMOTAM10', 'percent', 10, 150, '2027-12-31', 1000, 'both', now).run();
      await db.prepare(
        `INSERT OR IGNORE INTO suite_coupons (id, code, type, value, max_discount, expires_at, max_uses, used_count, total_saved, scope, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 1, ?)`
      ).bind('cpn_ramadan20', 'RAMADAN20', 'fixed', 20, 20, '2027-12-31', 1000, 'both', now).run();
    }
  } catch { /* ignore */ }

  // Seed default branch if empty
  try {
    const bCount = await db.prepare('SELECT COUNT(*) as c FROM suite_branches').first();
    if (!bCount || Number(bCount.c) === 0) {
      await db.prepare(
        `INSERT OR IGNORE INTO suite_branches (id, name, address, phone, manager_name, manager_email, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
      ).bind('main', 'الفرع الرئيسي', 'وسط البلد', '01034285561', 'خالد النمر', 'admin@elmotam.com', now).run();
    }
  } catch { /* ignore */ }

  // Seed starter inventory if empty
  try {
    const iCount = await db.prepare('SELECT COUNT(*) as c FROM suite_inventory_items').first();
    if (!iCount || Number(iCount.c) === 0) {
      const seeds = [
        ['inv_chicken', 'صدور فراخ', 'kg', 18, 5, 165],
        ['inv_beef', 'لحم مفروم', 'kg', 12, 4, 340],
        ['inv_bread', 'عيش برجر / شاورما', 'piece', 120, 30, 3],
        ['inv_cheese', 'شرائح جبنة شيدر', 'piece', 80, 20, 6],
        ['inv_oil', 'زيت قلي', 'liter', 15, 5, 78],
      ];
      for (const [id, name, unit, qty, minQty, cost] of seeds) {
        await db.prepare(
          `INSERT OR IGNORE INTO suite_inventory_items (id, name, unit, qty, min_qty, cost_price, branch_id, consumed_qty, waste_qty, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'main', 0, 0, ?)`
        ).bind(id, name, unit, qty, minQty, cost, now).run();
      }
    }
  } catch { /* ignore */ }

  // Seed default settings
  try {
    const sRow = await db.prepare('SELECT settings_json FROM suite_settings WHERE id = 1').first();
    if (!sRow) {
      await db.prepare(
        'INSERT OR REPLACE INTO suite_settings (id, settings_json, updated_at) VALUES (1, ?, ?)'
      ).bind(JSON.stringify(DEFAULT_SUITE_SETTINGS), now).run();
    }
  } catch { /* ignore */ }

  suiteSchemaReady = true;
}

async function getSettings(db) {
  const row = await db.prepare('SELECT settings_json FROM suite_settings WHERE id = 1').first();
  return { ...DEFAULT_SUITE_SETTINGS, ...safeJsonParse(row?.settings_json, {}) };
}

function mapCoupon(r) {
  return {
    id: r.id,
    code: r.code,
    type: r.type,
    value: Number(r.value) || 0,
    maxDiscount: Number(r.max_discount) || 0,
    expiresAt: r.expires_at || '',
    maxUses: Number(r.max_uses) || 0,
    usedCount: Number(r.used_count) || 0,
    totalSaved: Number(r.total_saved) || 0,
    scope: r.scope || 'both',
    active: Number(r.active) === 1,
    createdAt: r.created_at || '',
  };
}

function evaluateCoupon(coupon, subtotal, scope) {
  if (!coupon || !coupon.active) return { ok: false, error: 'الكود غلط او منتهي' };
  if (coupon.expiresAt && coupon.expiresAt < todayKey()) return { ok: false, error: 'الكود غلط او منتهي' };
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return { ok: false, error: 'الكود غلط او منتهي' };
  if (coupon.scope !== 'both' && coupon.scope !== scope) return { ok: false, error: 'هذا الكود لا ينطبق على هذا النوع من الطلبات' };
  let discount = coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : coupon.value;
  if (coupon.maxDiscount > 0) discount = Math.min(discount, coupon.maxDiscount);
  discount = Math.max(0, Math.min(subtotal, Math.round(discount * 100) / 100));
  return { ok: true, discountAmount: discount, coupon };
}

async function buildDailyReport(db) {
  const day = todayKey();
  const ordersRes = await db.prepare('SELECT data_json, opened_at, type, total, status FROM pos_orders WHERE opened_at LIKE ?').bind(`${day}%`).all();
  const rows = ordersRes?.results || [];
  let totalSales = 0;
  let hallCount = 0;
  let deliveryCount = 0;
  let voidsTotal = 0;
  let voidsItems = 0;
  let discountsTotal = 0;
  const itemCounts = new Map();
  const cashierSales = new Map();

  for (const r of rows) {
    const o = safeJsonParse(r.data_json, null);
    if (!o) continue;
    if (o.status !== 'voided') {
      const t = Number(o.total) || 0;
      totalSales += t;
      if (o.type === 'hall') hallCount++;
      else deliveryCount++;
      discountsTotal += Number(o.discountAmount) || 0;
      if (o.cashierName) {
        cashierSales.set(o.cashierName, (cashierSales.get(o.cashierName) || 0) + t);
      }
    }
    for (const it of o.items || []) {
      if (it.voided) {
        voidsItems += Number(it.qty) || 1;
        voidsTotal += (Number(it.price) || 0) * (Number(it.qty) || 1);
      } else {
        itemCounts.set(it.name, (itemCounts.get(it.name) || 0) + (Number(it.qty) || 1));
      }
    }
  }
  const topItem = [...itemCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  const topCashier = [...cashierSales.entries()].sort((a, b) => b[1] - a[1])[0];
  const settings = await getSettings(db);

  const text = [
    `تقرير اليوم - ${settings.restaurantName || 'المطعم'}:`,
    `مبيعات اليوم: ${Math.round(totalSales)}ج`,
    `عدد الاوردرات: ${hallCount + deliveryCount} (صالة ${hallCount} + دليفري ${deliveryCount})`,
    `احسن صنف: ${topItem ? `${topItem[0]} (${topItem[1]} قطعة)` : 'لا يوجد بعد'}`,
    `اجمالي الفويد: ${Math.round(voidsTotal)}ج (${voidsItems} اصناف)`,
    `اجمالي الخصومات: ${Math.round(discountsTotal)}ج`,
    `اكتر كاشير مبيعا: ${topCashier ? topCashier[0] : 'لا يوجد بعد'}`,
  ].join('\n');

  return { text, phone: settings.whatsappReportPhone || '01034285561', stats: { totalSales, hallCount, deliveryCount, voidsTotal, voidsItems, discountsTotal } };
}

async function runBackupSnapshot(db, kind = 'auto') {
  const [orders, coupons, inv, emps, revs, settings] = await Promise.all([
    db.prepare('SELECT id, data_json FROM pos_orders ORDER BY opened_at DESC LIMIT 500').all(),
    db.prepare('SELECT * FROM suite_coupons').all(),
    db.prepare('SELECT * FROM suite_inventory_items').all(),
    db.prepare('SELECT * FROM suite_employees').all(),
    db.prepare('SELECT * FROM suite_reviews ORDER BY created_at DESC LIMIT 300').all(),
    getSettings(db),
  ]);
  const summary = {
    ordersCount: (orders.results || []).length,
    couponsCount: (coupons.results || []).length,
    inventoryCount: (inv.results || []).length,
    employeesCount: (emps.results || []).length,
    reviewsCount: (revs.results || []).length,
  };
  const payload = {
    orders: (orders.results || []).map((r) => safeJsonParse(r.data_json, null)).filter(Boolean),
    coupons: coupons.results || [],
    inventory: inv.results || [],
    employees: emps.results || [],
    reviews: revs.results || [],
    settings,
  };
  const id = `bkp_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
  const now = new Date().toISOString();
  await db.prepare(
    'INSERT INTO suite_backups (id, kind, summary_json, data_json, created_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(id, kind, JSON.stringify(summary), JSON.stringify(payload), now).run();
  const nextSettings = { ...settings, lastBackupDate: todayKey() };
  await db.prepare('INSERT OR REPLACE INTO suite_settings (id, settings_json, updated_at) VALUES (1, ?, ?)').bind(JSON.stringify(nextSettings), now).run();
  return { id, kind, summary, createdAt: now };
}

export async function onRequest(context) {
  const { request, env, params } = context;
  try {
    if (!env.DB) return json({ ok: false, error: 'Database is not configured' }, 503);
    await ensureSchema(env.DB);
    const db = env.DB;

    const rawRoute = Array.isArray(params.route) ? params.route.join('/') : String(params.route || '');
    const route = rawRoute.replace(/^\/+|\/+$/g, '');
    const method = request.method.toUpperCase();

    // ---------- PUBLIC ENDPOINTS ----------
    if (route === 'public' && method === 'GET') {
      const [settings, branchesRes, tablesRes, resvRes, extrasRes] = await Promise.all([
        getSettings(db),
        db.prepare('SELECT * FROM suite_branches WHERE active = 1').all(),
        db.prepare('SELECT id, code, name, seats, area, status FROM pos_tables ORDER BY sort_order ASC, code ASC').all(),
        db.prepare("SELECT res_date, res_time, table_code, branch_id FROM suite_reservations WHERE status != 'cancelled'").all(),
        db.prepare('SELECT id, name, price FROM pos_extras WHERE active = 1 ORDER BY created_at ASC').all().catch(() => ({ results: [] })),
      ]);
      return json({
        ok: true,
        settings,
        branches: (branchesRes.results || []).map((b) => ({
          id: b.id, name: b.name, address: b.address, phone: b.phone,
          managerName: b.manager_name, managerEmail: b.manager_email, active: Number(b.active) === 1, createdAt: b.created_at,
        })),
        tables: tablesRes.results || [],
        bookedSlots: (resvRes.results || []).map((r) => ({
          date: r.res_date, time: r.res_time, tableCode: r.table_code, branchId: r.branch_id,
        })),
        extras: (extrasRes.results || []).map((e) => ({
          id: e.id, name: e.name, price: Number(e.price) || 0,
        })),
      });
    }

    if (route === 'coupons/validate' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const code = String(body.code || '').trim().toUpperCase();
      const subtotal = Number(body.subtotal) || 0;
      const scope = body.scope === 'hall' ? 'hall' : 'delivery';
      if (!code) return json({ ok: false, error: 'الكود غلط او منتهي' }, 400);
      const row = await db.prepare('SELECT * FROM suite_coupons WHERE upper(code) = ?').bind(code).first();
      const check = evaluateCoupon(row ? mapCoupon(row) : null, subtotal, scope);
      if (!check.ok) return json({ ok: false, error: check.error }, 400);
      return json({ ok: true, coupon: check.coupon, discountAmount: check.discountAmount });
    }

    if (route === 'coupons/redeem' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const code = String(body.code || '').trim().toUpperCase();
      const amt = Math.max(0, Number(body.discountAmount) || 0);
      await db.prepare('UPDATE suite_coupons SET used_count = used_count + 1, total_saved = total_saved + ? WHERE upper(code) = ?')
        .bind(amt, code).run();
      return json({ ok: true });
    }

    if (route === 'loyalty/lookup' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const phone = String(body.phone || '').replace(/[^\d]/g, '');
      if (!phone) return json({ ok: true, account: null });
      const r = await db.prepare('SELECT * FROM suite_loyalty_accounts WHERE phone = ?').bind(phone).first();
      if (!r) return json({ ok: true, account: null });
      return json({
        ok: true,
        account: {
          phone: r.phone, name: r.name || '', birthday: r.birthday || '',
          points: Number(r.points) || 0, totalSpent: Number(r.total_spent) || 0,
        },
      });
    }

    if (route === 'loyalty/earn' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const phone = String(body.phone || '').replace(/[^\d]/g, '');
      const spent = Math.max(0, Number(body.spent) || 0);
      if (!phone || spent <= 0) return json({ ok: true, pointsAdded: 0 });
      const settings = await getSettings(db);
      const pts = Math.floor((spent / 100) * (Number(settings.loyaltyPointsPer100) || 10));
      const now = new Date().toISOString();
      const existing = await db.prepare('SELECT * FROM suite_loyalty_accounts WHERE phone = ?').bind(phone).first();
      if (existing) {
        await db.prepare('UPDATE suite_loyalty_accounts SET points = points + ?, total_spent = total_spent + ?, name = COALESCE(NULLIF(?, ""), name), birthday = COALESCE(NULLIF(?, ""), birthday), updated_at = ? WHERE phone = ?')
          .bind(pts, spent, String(body.name || ''), String(body.birthday || ''), now, phone).run();
      } else {
        await db.prepare('INSERT INTO suite_loyalty_accounts (phone, name, birthday, points, total_spent, last_birthday_year, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?)')
          .bind(phone, String(body.name || ''), String(body.birthday || ''), pts, spent, now).run();
      }
      if (pts > 0) {
        await db.prepare('INSERT INTO suite_loyalty_logs (id, phone, type, points, amount_egp, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(`lyl_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`, phone, 'earn', pts, spent, String(body.note || 'مشتريات'), now).run();
      }
      return json({ ok: true, pointsAdded: pts });
    }

    if (route === 'reservations' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const date = String(body.date || '').trim();
      const time = String(body.time || '').trim();
      const guests = Math.max(1, Number(body.guests) || 2);
      const customerName = String(body.customerName || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      const branchId = String(body.branchId || 'main');
      let tableCode = String(body.tableCode || '').trim();
      if (!date || !time || !customerName || !customerPhone) {
        return json({ ok: false, error: 'برجاء استكمال جميع البيانات المطلوبة' }, 400);
      }
      // Check double booking
      if (tableCode) {
        const conflict = await db.prepare(
          "SELECT id FROM suite_reservations WHERE res_date = ? AND res_time = ? AND table_code = ? AND status != 'cancelled'"
        ).bind(date, time, tableCode).first();
        if (conflict) return json({ ok: false, error: 'هذه الطاولة محجوزة في نفس الوقت' }, 400);
      } else {
        const allTables = (await db.prepare('SELECT code, seats FROM pos_tables ORDER BY seats ASC, sort_order ASC').all()).results || [];
        const booked = new Set(((await db.prepare("SELECT table_code FROM suite_reservations WHERE res_date = ? AND res_time = ? AND status != 'cancelled'").bind(date, time).all()).results || []).map((x) => x.table_code));
        const pick = allTables.find((t) => !booked.has(t.code) && Number(t.seats) >= guests) || allTables.find((t) => !booked.has(t.code));
        tableCode = pick ? pick.code : 'T1';
      }
      const id = `rsv_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      const code = `R${String(Date.now()).slice(-4)}`;
      const now = new Date().toISOString();
      await db.prepare(
        `INSERT INTO suite_reservations (id, code, table_id, table_code, branch_id, res_date, res_time, guests, customer_name, customer_phone, occasion, status, notes, whatsapp_reminded, created_at)
         VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)`
      ).bind(id, code, tableCode, branchId, date, time, guests, customerName, customerPhone, String(body.occasion || ''), String(body.notes || ''), now).run();
      return json({
        ok: true,
        reservation: {
          id, code, tableId: '', tableCode, branchId, date, time, guests,
          customerName, customerPhone, occasion: String(body.occasion || ''),
          status: 'pending', notes: String(body.notes || ''), whatsappReminded: false, createdAt: now,
        },
      }, 201);
    }

    if (route === 'reviews' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const food = Math.max(1, Math.min(5, Number(body.foodRating) || 5));
      const service = Math.max(1, Math.min(5, Number(body.serviceRating) || 5));
      const speed = Math.max(1, Math.min(5, Number(body.speedRating) || 5));
      const avg = Math.round(((food + service + speed) / 3) * 10) / 10;
      const alertSent = food <= 2 || service <= 2 || speed <= 2 || avg <= 2.5 ? 1 : 0;
      const id = `rev_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      const now = new Date().toISOString();
      await db.prepare(
        `INSERT INTO suite_reviews (id, order_id, invoice_number, customer_name, customer_phone, food_rating, service_rating, speed_rating, avg_rating, note, alert_sent, branch_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id, String(body.orderId || ''), String(body.invoiceNumber || ''),
        String(body.customerName || 'عميل'), String(body.customerPhone || ''),
        food, service, speed, avg, String(body.note || ''), alertSent, String(body.branchId || 'main'), now
      ).run();
      return json({ ok: true, id, avgRating: avg, alertTriggered: alertSent === 1 }, 201);
    }

    if (route === 'public-order' && method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const type = body.type === 'hall' ? 'hall' : 'delivery';
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) return json({ ok: false, error: 'السلة فارغة' }, 400);
      const now = new Date().toISOString();
      const tableCode = String(body.tableCode || '').trim().toUpperCase();

      const newItems = rawItems.map((it) => ({
        lineId: `ln_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`,
        productId: String(it.productId || 'custom'),
        name: String(it.name || 'صنف'),
        price: Number(it.price) || 0,
        qty: Math.max(1, Number(it.qty) || 1),
        extras: Array.isArray(it.extras) ? it.extras : [],
        note: String(it.note || ''),
        hold: null,
        voided: false,
        billIndex: 1,
        sentToKitchen: true,
        kitchenReady: false,
      }));

      // If hall QR order and table already has an open order, append items!
      if (type === 'hall' && tableCode) {
        const openRow = await db.prepare(
          "SELECT * FROM pos_orders WHERE type = 'hall' AND status = 'open' AND upper(table_code) = ? ORDER BY opened_at DESC LIMIT 1"
        ).bind(tableCode).first();
        if (openRow) {
          const existingOrder = safeJsonParse(openRow.data_json, null);
          if (existingOrder) {
            existingOrder.items = [...(existingOrder.items || []), ...newItems];
            const subtotal = existingOrder.items
              .filter((x) => !x.voided)
              .reduce((s, x) => s + (x.price + (x.extras || []).reduce((es, e) => es + e.price * (e.qty || 1), 0)) * x.qty, 0);
            existingOrder.subtotal = subtotal;
            existingOrder.total = Math.max(0, subtotal - (existingOrder.discountAmount || 0) + (existingOrder.serviceAmount || 0) + (existingOrder.taxAmount || 0));
            existingOrder.updatedAt = now;
            await db.prepare('UPDATE pos_orders SET total = ?, data_json = ?, updated_at = ? WHERE id = ?')
              .bind(existingOrder.total, JSON.stringify(existingOrder), now, openRow.id).run();
            return json({ ok: true, order: existingOrder, trackingCode: existingOrder.invoiceNumber, etaMinutes: 20, addedToExisting: true });
          }
        }
      }

      const day = todayKey();
      const seqRow = await db.prepare('SELECT COUNT(*) as c FROM pos_orders WHERE opened_at LIKE ?').bind(`${day}%`).first();
      const dailySeq = (Number(seqRow?.c) || 0) + 1;
      const invoiceNumber = `#${dailySeq}`;
      const subtotal = newItems.reduce((s, x) => s + (x.price + (x.extras || []).reduce((es, e) => es + e.price * (e.qty || 1), 0)) * x.qty, 0);

      let discountAmount = 0;
      let appliedDiscount = null;
      if (body.couponCode) {
        const cpRow = await db.prepare('SELECT * FROM suite_coupons WHERE upper(code) = ?').bind(String(body.couponCode).trim().toUpperCase()).first();
        const check = evaluateCoupon(cpRow ? mapCoupon(cpRow) : null, subtotal, type);
        if (check.ok) {
          discountAmount = check.discountAmount;
          appliedDiscount = { type: check.coupon.type, value: check.coupon.value, scope: 'order', code: check.coupon.code, amount: discountAmount, byName: 'كوبون' };
          await db.prepare('UPDATE suite_coupons SET used_count = used_count + 1, total_saved = total_saved + ? WHERE id = ?').bind(discountAmount, check.coupon.id).run();
        }
      }

      const total = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
      const orderId = `ord_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
      const order = {
        id: orderId,
        invoiceNumber,
        dailySeq,
        type,
        status: type === 'hall' ? 'open' : 'new',
        tableId: tableCode ? `tbl_${tableCode}` : '',
        tableCode: tableCode || '',
        tableName: tableCode ? `طاولة ${tableCode}` : '',
        customerName: String(body.customerName || (type === 'hall' ? `عميل طاولة ${tableCode}` : 'عميل اونلاين')),
        customerPhone: String(body.customerPhone || ''),
        customerAddress: String(body.customerAddress || ''),
        cashierUid: type === 'hall' ? 'qr_table' : 'online_web',
        cashierName: type === 'hall' ? 'طلب QR طاولة' : 'طلب أونلاين',
        cashierRole: type === 'hall' ? 'hall_cashier' : 'delivery_cashier',
        openedAt: now,
        updatedAt: now,
        items: newItems,
        discount: appliedDiscount,
        servicePercent: 0,
        taxPercent: 0,
        subtotal,
        discountAmount,
        serviceAmount: 0,
        taxAmount: 0,
        total,
        commissionAmount: 0,
        netAmount: total,
        splitMode: 'none',
        splitCount: 1,
        paidBills: {},
        payments: [],
        transferLogs: [],
        notes: String(body.notes || ''),
        source: type === 'hall' ? 'qr_table' : 'online',
        paymentMethodRequested: body.paymentMethod || 'cash',
      };

      await db.prepare(
        `INSERT INTO pos_orders (id, invoice_number, daily_seq, type, status, table_id, table_code, cashier_uid, cashier_name, opened_at, closed_at, total, data_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)`
      ).bind(order.id, order.invoiceNumber, order.dailySeq, order.type, order.status, order.tableId, order.tableCode, order.cashierUid, order.cashierName, order.openedAt, order.total, JSON.stringify(order), now).run();

      if (type === 'hall' && tableCode) {
        await db.prepare("UPDATE pos_tables SET status = 'occupied', active_order_id = ?, updated_at = ? WHERE upper(code) = ?")
          .bind(order.id, now, tableCode).run();
        try {
          await db.prepare("UPDATE tables SET status = 'occupied', current_order_id = ?, opened_at = ?, updated_at = ? WHERE id = ?")
            .bind(order.id, now, now, order.tableId).run();
        } catch {
          // ignore if tables table doesn't have columns yet
        }
      }

      // Earn loyalty points on online order if phone given
      if (order.customerPhone && total > 0) {
        const cleanPh = order.customerPhone.replace(/[^\d]/g, '');
        if (cleanPh.length >= 8) {
          const settings = await getSettings(db);
          const pts = Math.floor((total / 100) * (Number(settings.loyaltyPointsPer100) || 10));
          const ex = await db.prepare('SELECT phone FROM suite_loyalty_accounts WHERE phone = ?').bind(cleanPh).first();
          if (ex) {
            await db.prepare('UPDATE suite_loyalty_accounts SET points = points + ?, total_spent = total_spent + ?, updated_at = ? WHERE phone = ?').bind(pts, total, now, cleanPh).run();
          } else {
            await db.prepare('INSERT INTO suite_loyalty_accounts (phone, name, birthday, points, total_spent, last_birthday_year, updated_at) VALUES (?, ?, "", ?, ?, 0, ?)').bind(cleanPh, order.customerName, pts, total, now).run();
          }
        }
      }

      return json({ ok: true, order, trackingCode: order.invoiceNumber, etaMinutes: type === 'hall' ? 20 : 35 }, 201);
    }

    if (route.startsWith('track/') && method === 'GET') {
      const rawCode = decodeURIComponent(route.slice(6)).trim();
      const normCode = rawCode.startsWith('#') ? rawCode : `#${rawCode}`;
      const row = await db.prepare(
        'SELECT data_json FROM pos_orders WHERE invoice_number = ? OR invoice_number = ? OR id = ? ORDER BY opened_at DESC LIMIT 1'
      ).bind(rawCode, normCode, rawCode).first();
      if (!row) return json({ ok: false, error: 'لم يتم العثور على هذا الطلب' }, 404);
      const o = safeJsonParse(row.data_json, null);
      return json({
        ok: true,
        order: {
          id: o.id, invoiceNumber: o.invoiceNumber, type: o.type, status: o.status,
          openedAt: o.openedAt, total: o.total, tableCode: o.tableCode,
          customerName: o.customerName, driverName: o.driverName || '',
          items: (o.items || []).map((x) => ({ name: x.name, qty: x.qty, kitchenReady: Boolean(x.kitchenReady), voided: Boolean(x.voided) })),
          etaMinutes: o.status === 'delivering' ? 15 : o.status === 'preparing' ? 25 : o.status === 'delivered' ? 0 : 35,
        },
      });
    }

    // ---------- PROTECTED STAFF / ADMIN ENDPOINTS ----------
    const user = await authenticate(request, env);
    if (!isStaff(user)) return json({ ok: false, error: 'غير مصرح لك بالوصول' }, 401);
    const admin = isAdmin(user);

    if (route === 'state' && method === 'GET') {
      const [coupons, loyaltyAcc, loyaltyLogs, inventory, recipes, suppliers, purchases, employees, attendance, reviews, branches, reservations, installments, backups, settings] = await Promise.all([
        db.prepare('SELECT * FROM suite_coupons ORDER BY created_at DESC').all(),
        db.prepare('SELECT * FROM suite_loyalty_accounts ORDER BY updated_at DESC LIMIT 300').all(),
        db.prepare('SELECT * FROM suite_loyalty_logs ORDER BY created_at DESC LIMIT 200').all(),
        db.prepare('SELECT * FROM suite_inventory_items ORDER BY name ASC').all(),
        db.prepare('SELECT * FROM suite_recipes').all(),
        db.prepare('SELECT * FROM suite_suppliers ORDER BY created_at DESC').all(),
        db.prepare('SELECT * FROM suite_purchase_invoices ORDER BY created_at DESC LIMIT 200').all(),
        db.prepare('SELECT * FROM suite_employees ORDER BY created_at DESC').all(),
        db.prepare('SELECT * FROM suite_attendance ORDER BY work_date DESC LIMIT 500').all(),
        db.prepare('SELECT * FROM suite_reviews ORDER BY created_at DESC LIMIT 300').all(),
        db.prepare('SELECT * FROM suite_branches ORDER BY created_at ASC').all(),
        db.prepare('SELECT * FROM suite_reservations ORDER BY res_date DESC, res_time DESC LIMIT 300').all(),
        db.prepare('SELECT * FROM suite_credit_installments ORDER BY created_at DESC LIMIT 200').all(),
        db.prepare('SELECT id, kind, summary_json, created_at FROM suite_backups ORDER BY created_at DESC LIMIT 30').all(),
        getSettings(db),
      ]);

      // Auto daily backup if past 03:00 and not done today
      const hour = new Date().getHours();
      if (hour >= 3 && settings.lastBackupDate !== todayKey()) {
        try { await runBackupSnapshot(db, 'auto'); } catch { /* ignore */ }
      }

      return json({
        ok: true,
        coupons: (coupons.results || []).map(mapCoupon),
        loyaltyAccounts: (loyaltyAcc.results || []).map((r) => ({
          phone: r.phone, name: r.name, birthday: r.birthday, points: Number(r.points) || 0,
          totalSpent: Number(r.total_spent) || 0, lastBirthdayYear: Number(r.last_birthday_year) || 0, updatedAt: r.updated_at,
        })),
        loyaltyLogs: (loyaltyLogs.results || []).map((r) => ({
          id: r.id, phone: r.phone, type: r.type, points: Number(r.points) || 0, amountEgp: Number(r.amount_egp) || 0, note: r.note, createdAt: r.created_at,
        })),
        inventory: (inventory.results || []).map((r) => ({
          id: r.id, name: r.name, unit: r.unit, qty: Number(r.qty) || 0, minQty: Number(r.min_qty) || 0,
          costPrice: Number(r.cost_price) || 0, branchId: r.branch_id || 'main', consumedQty: Number(r.consumed_qty) || 0, wasteQty: Number(r.waste_qty) || 0, updatedAt: r.updated_at,
        })),
        recipes: (recipes.results || []).map((r) => ({
          productId: r.product_id, productName: r.product_name, ingredients: safeJsonParse(r.ingredients_json, []), updatedAt: r.updated_at,
        })),
        suppliers: (suppliers.results || []).map((r) => ({
          id: r.id, name: r.name, phone: r.phone, materials: r.materials, totalDue: Number(r.total_due) || 0, createdAt: r.created_at,
        })),
        purchaseInvoices: (purchases.results || []).map((r) => ({
          id: r.id, supplierId: r.supplier_id, supplierName: r.supplier_name, items: safeJsonParse(r.items_json, []),
          total: Number(r.total) || 0, paid: Number(r.paid) || 0, date: r.invoice_date, notes: r.notes, createdAt: r.created_at,
        })),
        employees: (employees.results || []).map((r) => ({
          id: r.id, name: r.name, role: r.role, phone: r.phone, monthlySalary: Number(r.monthly_salary) || 0,
          hireDate: r.hire_date, shiftStart: r.shift_start || '10:00', branchId: r.branch_id || 'main', active: Number(r.active) === 1, createdAt: r.created_at,
        })),
        attendance: (attendance.results || []).map((r) => ({
          id: r.id, employeeId: r.employee_id, employeeName: r.employee_name, date: r.work_date,
          clockIn: r.clock_in, clockOut: r.clock_out, lateMinutes: Number(r.late_minutes) || 0,
          hoursWorked: Number(r.hours_worked) || 0, status: r.status || 'present',
          overtimeEgp: Number(r.overtime_egp) || 0, deductionEgp: Number(r.deduction_egp) || 0, notes: r.notes,
        })),
        reviews: (reviews.results || []).map((r) => ({
          id: r.id, orderId: r.order_id, invoiceNumber: r.invoice_number, customerName: r.customer_name, customerPhone: r.customer_phone,
          foodRating: Number(r.food_rating) || 5, serviceRating: Number(r.service_rating) || 5, speedRating: Number(r.speed_rating) || 5,
          avgRating: Number(r.avg_rating) || 5, note: r.note, alertSent: Number(r.alert_sent) === 1, branchId: r.branch_id || 'main', createdAt: r.created_at,
        })),
        branches: (branches.results || []).map((b) => ({
          id: b.id, name: b.name, address: b.address, phone: b.phone,
          managerName: b.manager_name, managerEmail: b.manager_email, active: Number(b.active) === 1, createdAt: b.created_at,
        })),
        reservations: (reservations.results || []).map((r) => ({
          id: r.id, code: r.code, tableId: r.table_id, tableCode: r.table_code, branchId: r.branch_id || 'main',
          date: r.res_date, time: r.res_time, guests: Number(r.guests) || 2,
          customerName: r.customer_name, customerPhone: r.customer_phone, occasion: r.occasion || '',
          status: r.status || 'pending', notes: r.notes || '', whatsappReminded: Number(r.whatsapp_reminded) === 1, createdAt: r.created_at,
        })),
        installments: (installments.results || []).map((r) => ({
          id: r.id, orderId: r.order_id, invoiceNumber: r.invoice_number, customerName: r.customer_name, customerPhone: r.customer_phone,
          total: Number(r.total) || 0, paidToday: Number(r.paid_today) || 0, dueLater: Number(r.due_later) || 0,
          dueDate: r.due_date, status: r.status || 'pending', createdAt: r.created_at,
        })),
        backups: (backups.results || []).map((b) => ({
          id: b.id, kind: b.kind, summary: safeJsonParse(b.summary_json, {}), createdAt: b.created_at,
        })),
        settings,
      });
    }

    if (route === 'coupons' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const b = await request.json().catch(() => ({}));
      const code = String(b.code || '').trim().toUpperCase();
      if (!code) return json({ ok: false, error: 'كود الكوبون مطلوب' }, 400);
      const id = b.id || `cpn_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      await db.prepare(
        `INSERT INTO suite_coupons (id, code, type, value, max_discount, expires_at, max_uses, used_count, total_saved, scope, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET code=excluded.code, type=excluded.type, value=excluded.value, max_discount=excluded.max_discount, expires_at=excluded.expires_at, max_uses=excluded.max_uses, scope=excluded.scope, active=excluded.active`
      ).bind(id, code, b.type === 'fixed' ? 'fixed' : 'percent', Number(b.value) || 0, Number(b.maxDiscount) || 0, String(b.expiresAt || ''), Number(b.maxUses) || 100, b.scope || 'both', b.active === false ? 0 : 1, new Date().toISOString()).run();
      return json({ ok: true, id });
    }

    if (route.startsWith('coupons/') && method === 'DELETE') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const id = decodeURIComponent(route.slice(8));
      await db.prepare('DELETE FROM suite_coupons WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }

    if (route === 'loyalty/redeem' && method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const phone = String(b.phone || '').replace(/[^\d]/g, '');
      const points = Math.max(0, Math.floor(Number(b.points) || 0));
      const row = await db.prepare('SELECT * FROM suite_loyalty_accounts WHERE phone = ?').bind(phone).first();
      if (!row || Number(row.points) < points || points < 100) {
        return json({ ok: false, error: 'رصيد النقاط غير كافٍ (الحد الأدنى 100 نقطة)' }, 400);
      }
      const settings = await getSettings(db);
      const discountAmount = Math.round(((points / 100) * (Number(settings.loyaltyValuePer100Pts) || 50)) * 100) / 100;
      const now = new Date().toISOString();
      await db.prepare('UPDATE suite_loyalty_accounts SET points = points - ?, updated_at = ? WHERE phone = ?').bind(points, now, phone).run();
      await db.prepare('INSERT INTO suite_loyalty_logs (id, phone, type, points, amount_egp, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(`lyl_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`, phone, 'redeem', -points, discountAmount, String(b.note || 'استبدال نقاط'), now).run();
      return json({ ok: true, discountAmount, remainingPoints: Number(row.points) - points });
    }

    if (route === 'loyalty/birthday-bonus' && method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const phone = String(b.phone || '').replace(/[^\d]/g, '');
      const yr = new Date().getFullYear();
      const row = await db.prepare('SELECT * FROM suite_loyalty_accounts WHERE phone = ?').bind(phone).first();
      if (!row) return json({ ok: false, error: 'العميل غير موجود' }, 404);
      if (Number(row.last_birthday_year) === yr) return json({ ok: false, error: 'تم منح هدية عيد الميلاد هذا العام بالفعل' }, 400);
      const now = new Date().toISOString();
      await db.prepare('UPDATE suite_loyalty_accounts SET points = points + 100, last_birthday_year = ?, updated_at = ? WHERE phone = ?').bind(yr, now, phone).run();
      await db.prepare('INSERT INTO suite_loyalty_logs (id, phone, type, points, amount_egp, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(`lyl_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`, phone, 'birthday', 100, 0, 'هدية عيد ميلاد', now).run();
      return json({ ok: true, bonusPoints: 100, message: 'كل سنة وانت طيب! تم إضافة 100 نقطة هدية لرصيدك 🎉' });
    }

    if (route === 'inventory' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const b = await request.json().catch(() => ({}));
      const id = b.id || `inv_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      const now = new Date().toISOString();
      await db.prepare(
        `INSERT INTO suite_inventory_items (id, name, unit, qty, min_qty, cost_price, branch_id, consumed_qty, waste_qty, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, unit=excluded.unit, qty=excluded.qty, min_qty=excluded.min_qty, cost_price=excluded.cost_price, branch_id=excluded.branch_id, updated_at=excluded.updated_at`
      ).bind(id, String(b.name || 'خامة'), b.unit || 'kg', Number(b.qty) || 0, Number(b.minQty) || 5, Number(b.costPrice) || 0, String(b.branchId || 'main'), now).run();
      return json({ ok: true, id });
    }

    if (route.startsWith('inventory/') && method === 'DELETE') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      await db.prepare('DELETE FROM suite_inventory_items WHERE id = ?').bind(decodeURIComponent(route.slice(10))).run();
      return json({ ok: true });
    }

    if (route === 'inventory/waste' && method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const w = Math.max(0, Number(b.wasteQty) || 0);
      await db.prepare('UPDATE suite_inventory_items SET qty = MAX(0, qty - ?), waste_qty = waste_qty + ?, updated_at = ? WHERE id = ?')
        .bind(w, w, new Date().toISOString(), String(b.id || '')).run();
      return json({ ok: true });
    }

    if (route === 'inventory/consume' && method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const items = Array.isArray(b.items) ? b.items : [];
      const now = new Date().toISOString();
      for (const it of items) {
        const rec = await db.prepare('SELECT ingredients_json FROM suite_recipes WHERE product_id = ?').bind(String(it.productId || '')).first();
        if (!rec) continue;
        const ings = safeJsonParse(rec.ingredients_json, []);
        for (const ing of ings) {
          const used = (Number(ing.qty) || 0) * (Number(it.qty) || 1);
          if (used > 0) {
            await db.prepare('UPDATE suite_inventory_items SET qty = MAX(0, qty - ?), consumed_qty = consumed_qty + ?, updated_at = ? WHERE id = ?')
              .bind(used, used, now, ing.inventoryId).run();
          }
        }
      }
      return json({ ok: true });
    }

    if (route === 'recipes' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const b = await request.json().catch(() => ({}));
      await db.prepare('INSERT OR REPLACE INTO suite_recipes (product_id, product_name, ingredients_json, updated_at) VALUES (?, ?, ?, ?)')
        .bind(String(b.productId || ''), String(b.productName || ''), JSON.stringify(Array.isArray(b.ingredients) ? b.ingredients : []), new Date().toISOString()).run();
      return json({ ok: true });
    }

    if (route === 'suppliers' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const b = await request.json().catch(() => ({}));
      const id = b.id || `sup_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      await db.prepare(
        `INSERT INTO suite_suppliers (id, name, phone, materials, total_due, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, phone=excluded.phone, materials=excluded.materials, total_due=excluded.total_due`
      ).bind(id, String(b.name || 'مورد'), String(b.phone || ''), String(b.materials || ''), Number(b.totalDue) || 0, new Date().toISOString()).run();
      return json({ ok: true, id });
    }

    if (route === 'purchases' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const b = await request.json().catch(() => ({}));
      const items = Array.isArray(b.items) ? b.items : [];
      const total = items.reduce((s, x) => s + (Number(x.qty) || 0) * (Number(x.unitCost) || 0), 0);
      const paid = Math.max(0, Number(b.paid) || 0);
      const sup = await db.prepare('SELECT name FROM suite_suppliers WHERE id = ?').bind(String(b.supplierId || '')).first();
      const id = `pur_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      const now = new Date().toISOString();
      await db.prepare(
        'INSERT INTO suite_purchase_invoices (id, supplier_id, supplier_name, items_json, total, paid, invoice_date, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(id, String(b.supplierId || ''), sup?.name || '', JSON.stringify(items), total, paid, String(b.date || todayKey()), String(b.notes || ''), now).run();
      // Auto increase stock
      for (const it of items) {
        if (it.inventoryId && Number(it.qty) > 0) {
          await db.prepare('UPDATE suite_inventory_items SET qty = qty + ?, cost_price = ?, updated_at = ? WHERE id = ?')
            .bind(Number(it.qty), Number(it.unitCost) || 0, now, it.inventoryId).run();
        }
      }
      if (total > paid && b.supplierId) {
        await db.prepare('UPDATE suite_suppliers SET total_due = total_due + ? WHERE id = ?').bind(total - paid, String(b.supplierId)).run();
      }
      return json({ ok: true, id, total });
    }

    if (route === 'employees' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const b = await request.json().catch(() => ({}));
      const id = b.id || `emp_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      await db.prepare(
        `INSERT INTO suite_employees (id, name, role, phone, monthly_salary, hire_date, shift_start, branch_id, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, role=excluded.role, phone=excluded.phone, monthly_salary=excluded.monthly_salary, hire_date=excluded.hire_date, shift_start=excluded.shift_start, branch_id=excluded.branch_id, active=excluded.active`
      ).bind(id, String(b.name || 'موظف'), String(b.role || 'كاشير'), String(b.phone || ''), Number(b.monthlySalary) || 0, String(b.hireDate || todayKey()), String(b.shiftStart || '10:00'), String(b.branchId || 'main'), b.active === false ? 0 : 1, new Date().toISOString()).run();
      return json({ ok: true, id });
    }

    if (route.startsWith('employees/') && method === 'DELETE') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      await db.prepare('DELETE FROM suite_employees WHERE id = ?').bind(decodeURIComponent(route.slice(10))).run();
      return json({ ok: true });
    }

    if (route === 'attendance/clock' && method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const emp = await db.prepare('SELECT * FROM suite_employees WHERE id = ?').bind(String(b.employeeId || '')).first();
      if (!emp) return json({ ok: false, error: 'الموظف غير موجود' }, 404);
      const day = todayKey();
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const existing = await db.prepare('SELECT * FROM suite_attendance WHERE employee_id = ? AND work_date = ?').bind(emp.id, day).first();
      if (b.action === 'in') {
        const [sh, sm] = String(emp.shift_start || '10:00').split(':').map((n) => Number(n) || 0);
        const shiftMin = sh * 60 + sm;
        const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();
        const late = Math.max(0, nowMin - shiftMin);
        const status = late > 15 ? 'late' : 'present';
        if (existing) {
          await db.prepare('UPDATE suite_attendance SET clock_in = ?, late_minutes = ?, status = ? WHERE id = ?')
            .bind(nowIso, late, status, existing.id).run();
        } else {
          await db.prepare('INSERT INTO suite_attendance (id, employee_id, employee_name, work_date, clock_in, clock_out, late_minutes, hours_worked, status, overtime_egp, deduction_egp, notes) VALUES (?, ?, ?, ?, ?, "", ?, 0, ?, 0, 0, "")')
            .bind(`att_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`, emp.id, emp.name, day, nowIso, late, status).run();
        }
        return json({ ok: true, lateMinutes: late, status });
      } else {
        if (!existing || !existing.clock_in) return json({ ok: false, error: 'لم يتم تسجيل دخول اليوم بعد' }, 400);
        const hrs = Math.max(0, Math.round(((nowDate.getTime() - new Date(existing.clock_in).getTime()) / 3600000) * 100) / 100);
        const ot = Number(b.overtimeEgp) || Number(existing.overtime_egp) || 0;
        const ded = Number(b.deductionEgp) || Number(existing.deduction_egp) || 0;
        await db.prepare('UPDATE suite_attendance SET clock_out = ?, hours_worked = ?, overtime_egp = ?, deduction_egp = ? WHERE id = ?')
          .bind(nowIso, hrs, ot, ded, existing.id).run();
        return json({ ok: true, hoursWorked: hrs });
      }
    }

    if (route === 'branches' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const b = await request.json().catch(() => ({}));
      const id = b.id || `br_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      await db.prepare(
        `INSERT INTO suite_branches (id, name, address, phone, manager_name, manager_email, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name=excluded.name, address=excluded.address, phone=excluded.phone, manager_name=excluded.manager_name, manager_email=excluded.manager_email, active=excluded.active`
      ).bind(id, String(b.name || 'فرع جديد'), String(b.address || ''), String(b.phone || ''), String(b.managerName || ''), String(b.managerEmail || ''), b.active === false ? 0 : 1, new Date().toISOString()).run();
      return json({ ok: true, id });
    }

    if (route.startsWith('branches/') && method === 'DELETE') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      await db.prepare('DELETE FROM suite_branches WHERE id = ?').bind(decodeURIComponent(route.slice(9))).run();
      return json({ ok: true });
    }

    if (route === 'reservations/status' && method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const st = ['pending', 'confirmed', 'arrived', 'cancelled'].includes(b.status) ? b.status : 'confirmed';
      await db.prepare('UPDATE suite_reservations SET status = ?, whatsapp_reminded = COALESCE(?, whatsapp_reminded) WHERE id = ?')
        .bind(st, b.whatsappReminded === true ? 1 : null, String(b.id || '')).run();
      return json({ ok: true });
    }

    if (route === 'installments' && method === 'POST') {
      const b = await request.json().catch(() => ({}));
      const total = Number(b.total) || 0;
      const paidToday = Number(b.paidToday) || Math.round(total / 2);
      const dueLater = Math.max(0, total - paidToday);
      const dueDate = b.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const id = `inst_${Date.now()}_${crypto.randomUUID().slice(0, 5)}`;
      await db.prepare(
        'INSERT INTO suite_credit_installments (id, order_id, invoice_number, customer_name, customer_phone, total, paid_today, due_later, due_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, "pending", ?)'
      ).bind(id, String(b.orderId || ''), String(b.invoiceNumber || ''), String(b.customerName || 'عميل'), String(b.customerPhone || ''), total, paidToday, dueLater, dueDate, new Date().toISOString()).run();
      return json({ ok: true, id, dueLater, dueDate });
    }

    if (route === 'installments/pay' && method === 'POST') {
      const b = await request.json().catch(() => ({}));
      await db.prepare("UPDATE suite_credit_installments SET status = 'paid' WHERE id = ?").bind(String(b.id || '')).run();
      return json({ ok: true });
    }

    if (route === 'settings' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const b = await request.json().catch(() => ({}));
      const current = await getSettings(db);
      const next = { ...current, ...b };
      await db.prepare('INSERT OR REPLACE INTO suite_settings (id, settings_json, updated_at) VALUES (1, ?, ?)')
        .bind(JSON.stringify(next), new Date().toISOString()).run();
      return json({ ok: true, settings: next });
    }

    if (route === 'backups/run' && method === 'POST') {
      if (!admin) return json({ ok: false, error: 'صلاحية إدارة فقط' }, 403);
      const snap = await runBackupSnapshot(db, 'manual');
      return json({ ok: true, backup: snap });
    }

    if (route === 'reports/whatsapp-daily' && method === 'POST') {
      const rep = await buildDailyReport(db);
      return json({ ok: true, ...rep });
    }

    return json({ ok: false, error: 'المسار غير موجود' }, 404);
  } catch (err) {
    return json({ ok: false, error: err?.message || 'Internal Server Error' }, 500);
  }
}
