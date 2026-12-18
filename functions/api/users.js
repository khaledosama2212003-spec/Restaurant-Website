const RESERVED_ADMIN_EMAILS = new Set([
  'admin@elmotam.com',
  'khaledalnimr2212003@gmail.com',
]);

const DEFAULT_PERMISSIONS_BY_ROLE = {
  customer: { viewOrders: false, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  delivery: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  cashier: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  hall_cashier: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  delivery_cashier: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  accountant: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: true },
  sales: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: true, sendNotifications: true, viewReports: false },
  warehouse: { viewOrders: false, editMenu: true, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  admin: { viewOrders: true, editMenu: true, manageBranches: true, manageLoyalty: true, sendNotifications: true, viewReports: true },
  owner: { viewOrders: true, editMenu: true, manageBranches: true, manageLoyalty: true, sendNotifications: true, viewReports: true },
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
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
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function getJwtSecret(env) {
  const envSecret =
    (typeof env?.JWT_SECRET === 'string' && env.JWT_SECRET.trim()) ||
    (typeof env?.ADMIN_API_TOKEN === 'string' && env.ADMIN_API_TOKEN.trim()) ||
    '';
  if (envSecret) return envSecret;

  const r2 = getR2(env);
  if (!r2 || typeof r2.get !== 'function') return null;
  try {
    const existing = await r2.get('.jwt_signing_key');
    if (existing) {
      const val = (await existing.text()).trim();
      if (val.length >= 32) return val;
    }
  } catch {
    // ignore R2 read errors
  }
  return null;
}

async function verifyJwt(token, secret) {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      fromBase64Url(sigB64),
      encoder.encode(`${headerB64}.${payloadB64}`)
    );
    if (!valid) return null;
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

async function authenticateAdmin(request, env) {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const configuredToken = typeof env?.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
  if (configuredToken && constantTimeEqual(token, configuredToken)) {
    return {
      uid: 'admin1',
      email: (typeof env?.ADMIN_EMAIL === 'string' && env.ADMIN_EMAIL.trim() ? env.ADMIN_EMAIL.trim() : 'admin@elmotam.com').toLowerCase(),
      role: 'owner',
      provider: 'token',
    };
  }

  const secret = await getJwtSecret(env);
  const payload = await verifyJwt(token, secret);
  if (!payload || !payload.uid) return null;
  const role = String(payload.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'owner' && payload.provider !== 'token') return null;
  return {
    uid: String(payload.uid),
    email: String(payload.email || '').toLowerCase(),
    role,
    provider: String(payload.provider || 'email'),
  };
}

function safeParsePermissions(raw, role) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // fall through
    }
  }
  const key = String(role || 'cashier').toLowerCase();
  return DEFAULT_PERMISSIONS_BY_ROLE[key] || DEFAULT_PERMISSIONS_BY_ROLE.cashier;
}

async function safeAlter(db, sql) {
  try {
    await db.prepare(sql).run();
  } catch {
    // column may already exist
  }
}

async function ensureUsersTable(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS users (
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
      )`
    )
    .run();

  await safeAlter(db, "ALTER TABLE users ADD COLUMN password TEXT");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN password_hash TEXT");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN password_salt TEXT DEFAULT ''");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN display_name TEXT");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN display_name_set INTEGER DEFAULT 1");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN branch TEXT DEFAULT ''");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN branch_id TEXT DEFAULT ''");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN permissions TEXT DEFAULT '{}'");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN provider TEXT DEFAULT 'email'");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN active INTEGER DEFAULT 1");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN verified INTEGER DEFAULT 1");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'active'");
  await safeAlter(db, "ALTER TABLE users ADD COLUMN email_verified INTEGER DEFAULT 1");
}

function sanitizeUser(u) {
  return {
    id: u.id,
    uid: u.id,
    name: u.name || u.display_name || '',
    email: u.email || '',
    role: u.role || 'cashier',
    branch: u.branch_id || u.branch || '',
    branchId: u.branch_id || u.branch || '',
    preferredBranchId: u.branch_id || u.branch || '',
    permissions: safeParsePermissions(u.permissions, u.role),
    created_at: u.created_at || '',
    active: u.active === 0 ? 0 : 1,
    verified: 1,
    status: u.active === 0 ? 'inactive' : 'active',
    email_verified: 1,
  };
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestGet(context) {
  try {
    const { request, env } = context;
    const authUser = await authenticateAdmin(request, env);
    if (!authUser) {
      return json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' }, 401);
    }
    const db = getDb(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات غير متصلة.' }, 503);
    }
    await ensureUsersTable(db);
    const result = await db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
    const users = (result?.results || []).map(sanitizeUser);
    return json({ ok: true, success: true, users });
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ أثناء جلب المستخدمين.' }, 500);
  }
}

export async function onRequestPost(context) {
  try {
    const { request, env } = context;
    const authUser = await authenticateAdmin(request, env);
    if (!authUser) {
      return json({ ok: false, success: false, error: 'غير مصرح لك بإنشاء مستخدمين.' }, 401);
    }
    const db = getDb(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات غير متصلة.' }, 503);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, success: false, error: 'بيانات الطلب غير صالحة (JSON).' }, 400);
    }

    const name = String(body?.name || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const role = String(body?.role || 'cashier').trim().toLowerCase();
    const branch = String(body?.branch ?? body?.branchId ?? '').trim();
    const permsObj =
      body?.permissions && typeof body.permissions === 'object'
        ? body.permissions
        : safeParsePermissions(null, role);
    const permissions = JSON.stringify(permsObj);

    if (RESERVED_ADMIN_EMAILS.has(email)) {
      return json({ ok: false, success: false, error: 'الايميل ده محجوز للادارة الرئيسية' }, 400);
    }
    if (!name || !email || !password) {
      return json({ ok: false, success: false, error: 'الاسم والايميل والباسورد مطلوبين.' }, 400);
    }
    if (!EMAIL_PATTERN.test(email)) {
      return json({ ok: false, success: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
    }
    if (password.length < 4) {
      return json({ ok: false, success: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' }, 400);
    }

    await ensureUsersTable(db);
    const existing = await db
      .prepare('SELECT id FROM users WHERE lower(email) = ?')
      .bind(email)
      .first();
    if (existing) {
      return json({ ok: false, success: false, error: 'الايميل موجود قبل كده' }, 400);
    }

    const hashedPassword = await sha256Hex(password);
    const id = `usr_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
    const now = new Date().toISOString();

    try {
      await db
        .prepare(
          `INSERT INTO users (id, name, email, password, password_hash, password_salt, display_name, display_name_set, role, branch_id, permissions, provider, created_at, active, verified, status, email_verified)
           VALUES (?, ?, ?, ?, ?, '', ?, 1, ?, ?, ?, 'email', ?, 1, 1, 'active', 1)`
        )
        .bind(id, name, email, hashedPassword, hashedPassword, name, role, branch, permissions, now)
        .run();
    } catch {
      await db
        .prepare(
          `INSERT INTO users (id, name, email, password, role, permissions, created_at, active)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
        )
        .bind(id, name, email, hashedPassword, role, permissions, now)
        .run();
    }

    const newUser = {
      id,
      uid: id,
      name,
      email,
      role,
      branch,
      branchId: branch,
      preferredBranchId: branch,
      permissions: permsObj,
      created_at: now,
      active: 1,
      verified: 1,
      status: 'active',
      email_verified: 1,
    };

    return json(
      {
        ok: true,
        success: true,
        message: 'تم انشاء المستخدم بنجاح',
        id,
        user: newUser,
      },
      201
    );
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.toUpperCase().includes('UNIQUE')) {
      return json({ ok: false, success: false, error: 'الايميل موجود قبل كده' }, 400);
    }
    return json({ ok: false, success: false, error: msg || 'حدث خطأ أثناء إنشاء المستخدم.' }, 500);
  }
}

export async function onRequest() {
  return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
}
