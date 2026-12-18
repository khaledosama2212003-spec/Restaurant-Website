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

function getTargetId(context) {
  const raw = context?.params?.id;
  if (typeof raw === 'string' && raw.trim()) return decodeURIComponent(raw.trim());
  const parts = new URL(context.request.url).pathname.split('/').filter(Boolean);
  return parts.length >= 3 ? decodeURIComponent(parts[2]) : '';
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
  const key = String(role || 'cashier').toLowerCase();
  return DEFAULT_PERMISSIONS_BY_ROLE[key] || DEFAULT_PERMISSIONS_BY_ROLE.cashier;
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Methods': 'PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequestPatch(context) {
  try {
    const { request, env } = context;
    const authUser = await authenticateAdmin(request, env);
    if (!authUser) {
      return json({ ok: false, success: false, error: 'غير مصرح لك بتعديل المستخدمين.' }, 401);
    }
    const db = getDb(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات غير متصلة.' }, 503);
    }
    const targetId = getTargetId(context);
    if (!targetId) {
      return json({ ok: false, success: false, error: 'معرف المستخدم غير صحيح.' }, 400);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, success: false, error: 'بيانات الطلب غير صالحة (JSON).' }, 400);
    }

    const target = await db.prepare('SELECT * FROM users WHERE id = ?').bind(targetId).first();
    if (!target) {
      return json({ ok: false, success: false, error: 'المستخدم غير موجود.' }, 404);
    }
    if (targetId === 'admin1' || RESERVED_ADMIN_EMAILS.has(String(target.email || '').toLowerCase())) {
      return json({ ok: false, success: false, error: 'لا يمكن تعديل حساب الإدارة الرئيسية.' }, 403);
    }

    const nextName = body?.name !== undefined ? String(body.name).trim() : target.name;
    const nextRole = body?.role !== undefined ? String(body.role).trim().toLowerCase() : target.role;
    const nextBranch =
      body?.branch !== undefined
        ? String(body.branch).trim()
        : body?.branchId !== undefined
        ? String(body.branchId).trim()
        : target.branch_id || target.branch || '';
    const nextActive = body?.active !== undefined ? (body.active ? 1 : 0) : target.active === 0 ? 0 : 1;
    const nextPerms =
      body?.permissions !== undefined
        ? typeof body.permissions === 'string'
          ? body.permissions
          : JSON.stringify(body.permissions)
        : target.permissions || JSON.stringify(safeParsePermissions(null, nextRole));

    try {
      await db
        .prepare('UPDATE users SET name = ?, role = ?, branch = ?, branch_id = ?, permissions = ?, active = ? WHERE id = ?')
        .bind(nextName, nextRole, nextBranch, nextBranch, nextPerms, nextActive, targetId)
        .run();
    } catch {
      try {
        await db
          .prepare('UPDATE users SET name = ?, role = ?, branch_id = ?, permissions = ?, active = ? WHERE id = ?')
          .bind(nextName, nextRole, nextBranch, nextPerms, nextActive, targetId)
          .run();
      } catch {
        await db
          .prepare('UPDATE users SET name = ?, role = ?, permissions = ?, active = ? WHERE id = ?')
          .bind(nextName, nextRole, nextPerms, nextActive, targetId)
          .run();
      }
    }

    return json({ ok: true, success: true, message: 'تم تحديث المستخدم بنجاح' });
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ أثناء تحديث المستخدم.' }, 500);
  }
}

export async function onRequestDelete(context) {
  try {
    const { request, env } = context;
    const authUser = await authenticateAdmin(request, env);
    if (!authUser) {
      return json({ ok: false, success: false, error: 'غير مصرح لك بحذف المستخدمين.' }, 401);
    }
    const envAdminEmail = (
      typeof env?.ADMIN_EMAIL === 'string' && env.ADMIN_EMAIL.trim()
        ? env.ADMIN_EMAIL.trim()
        : 'admin@elmotam.com'
    ).toLowerCase();
    const isOwner =
      authUser.uid === 'admin1' ||
      authUser.role === 'owner' ||
      authUser.provider === 'token' ||
      authUser.email === envAdminEmail ||
      RESERVED_ADMIN_EMAILS.has(authUser.email);
    if (!isOwner) {
      return json({ ok: false, success: false, error: 'معندكش صلاحية لحذف المستخدمين (الإدارة العليا فقط)' }, 403);
    }

    const db = getDb(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات غير متصلة.' }, 503);
    }
    const targetId = getTargetId(context);
    if (!targetId) {
      return json({ ok: false, success: false, error: 'معرف المستخدم غير صحيح.' }, 400);
    }
    if (targetId === 'admin1') {
      return json({ ok: false, success: false, error: 'لا يمكن حذف حساب المالك الرئيسي.' }, 400);
    }

    const target = await db.prepare('SELECT id, email FROM users WHERE id = ?').bind(targetId).first();
    if (!target) {
      return json({ ok: false, success: false, error: 'المستخدم غير موجود.' }, 404);
    }
    if (RESERVED_ADMIN_EMAILS.has(String(target.email || '').toLowerCase())) {
      return json({ ok: false, success: false, error: 'لا يمكن حذف حساب الإدارة الرئيسية.' }, 403);
    }

    await db.prepare('DELETE FROM users WHERE id = ?').bind(targetId).run();
    return json({ ok: true, success: true, deleted: targetId, message: 'تم حذف المستخدم بنجاح' });
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ أثناء حذف المستخدم.' }, 500);
  }
}

export async function onRequest() {
  return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
}
