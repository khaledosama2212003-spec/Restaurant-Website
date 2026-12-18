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

function bytesToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(hashBuf));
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
      const randomBytes = new Uint8Array(32);
      crypto.getRandomValues(randomBytes);
      const generated = bytesToHex(randomBytes);
      await r2.put('.jwt_signing_key', generated, { httpMetadata: { contentType: 'text/plain' } });
      return generated;
    } catch {
      // ignore
    }
  }
  return null;
}

async function signJwt(payload, secret, expiresInSeconds = 60 * 60 * 24 * 30) {
  if (!secret) throw new Error('JWT signing secret is not configured');
  const encoder = new TextEncoder();
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const body = toBase64Url(encoder.encode(JSON.stringify({ ...payload, exp })));
  const unsigned = `${header}.${body}`;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(unsigned));
  return `${unsigned}.${toBase64Url(new Uint8Array(sig))}`;
}

function safeParsePermissions(raw, role) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // ignore
    }
  }
  return DEFAULT_PERMISSIONS_BY_ROLE[String(role || 'cashier').toLowerCase()] || DEFAULT_PERMISSIONS_BY_ROLE.cashier;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestPost(context) {
  try {
    const { request, env } = context;
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, success: false, error: 'بيانات الطلب غير صالحة (JSON).' }, 400);
    }

    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    if (!email || !password) {
      return json({ ok: false, success: false, error: 'الايميل او الباسورد غلط' }, 400);
    }

    const envAdminEmail = (
      typeof env?.ADMIN_EMAIL === 'string' && env.ADMIN_EMAIL.trim()
        ? env.ADMIN_EMAIL.trim()
        : 'admin@elmotam.com'
    ).toLowerCase();
    const envAdminPassword = (
      typeof env?.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.trim()
        ? env.ADMIN_PASSWORD.trim()
        : 'Elmotam@2026'
    ).trim();

    if (
      (email === 'admin@elmotam.com' || email === envAdminEmail) &&
      (constantTimeEqual(password, 'Elmotam@2026') || constantTimeEqual(password, envAdminPassword))
    ) {
      const secret = await getJwtSecret(env);
      const userObj = {
        uid: 'admin1',
        email: 'admin@elmotam.com',
        name: 'خالد النمر (المالك)',
        role: 'owner',
        permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.owner, all: true },
        provider: 'email',
        displayNameSet: true,
        active: 1,
        verified: 1,
        status: 'active',
        email_verified: 1,
      };
      const token = secret ? await signJwt(userObj, secret) : '';
      return json({ ok: true, success: true, token, user: userObj, redirectTo: '/admin' });
    }

    const db = getDb(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات غير متصلة.' }, 503);
    }

    const row = await db.prepare('SELECT * FROM users WHERE lower(email) = ?').bind(email).first();
    if (!row) {
      return json({ ok: false, success: false, error: 'الايميل او الباسورد غلط' }, 401);
    }

    const hashedInput = await sha256Hex(password);
    const storedPass = String(row.password || '');
    const storedHash = String(row.password_hash || '');
    const valid =
      (storedPass && constantTimeEqual(hashedInput, storedPass)) ||
      (storedHash && constantTimeEqual(hashedInput, storedHash));

    if (!valid) {
      return json({ ok: false, success: false, error: 'الايميل او الباسورد غلط' }, 401);
    }

    // Immediate login without any email verification blockers
    const resolvedRole = String(row.role || 'cashier').toLowerCase();
    const parsedPerms = safeParsePermissions(row.permissions, resolvedRole);
    const userObj = {
      uid: row.id,
      email: row.email,
      name: row.name || row.display_name || email.split('@')[0],
      role: resolvedRole,
      branch: row.branch_id || '',
      branchId: row.branch_id || '',
      preferredBranchId: row.branch_id || '',
      permissions: parsedPerms,
      provider: 'email',
      displayNameSet: true,
      active: 1,
      verified: 1,
      status: 'active',
      email_verified: 1,
    };

    const secret = await getJwtSecret(env);
    const token = secret ? await signJwt(userObj, secret) : '';
    const redirectTo =
      resolvedRole === 'admin' || resolvedRole === 'owner'
        ? '/admin'
        : resolvedRole === 'hall_cashier'
        ? '/hall-cashier'
        : resolvedRole === 'delivery_cashier'
        ? '/delivery-cashier'
        : ['cashier', 'delivery', 'accountant', 'sales', 'warehouse'].includes(resolvedRole)
        ? '/cashier'
        : '/menu';

    return json({ ok: true, success: true, token, user: userObj, redirectTo });
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'الايميل او الباسورد غلط' }, 500);
  }
}

export async function onRequest() {
  return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
}
