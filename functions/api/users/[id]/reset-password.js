const RESERVED_ADMIN_EMAILS = new Set([
  'admin@elmotam.com',
  'khaledalnimr2212003@gmail.com',
]);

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
    return { uid: 'admin1', role: 'owner', provider: 'token' };
  }

  const secret = await getJwtSecret(env);
  const payload = await verifyJwt(token, secret);
  if (!payload || !payload.uid) return null;
  const role = String(payload.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'owner' && payload.provider !== 'token') return null;
  return { uid: String(payload.uid), role, provider: String(payload.provider || 'email') };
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
    const authUser = await authenticateAdmin(request, env);
    if (!authUser) {
      return json({ ok: false, success: false, error: 'غير مصرح لك بتغيير كلمة المرور.' }, 401);
    }
    const db = getDb(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات غير متصلة.' }, 503);
    }
    const targetId = typeof context?.params?.id === 'string' ? decodeURIComponent(context.params.id.trim()) : '';
    if (!targetId) {
      return json({ ok: false, success: false, error: 'معرف المستخدم غير صحيح.' }, 400);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, success: false, error: 'بيانات الطلب غير صالحة (JSON).' }, 400);
    }
    const newPassword = String(body?.newPassword || '').trim();
    if (newPassword.length < 4) {
      return json({ ok: false, success: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف.' }, 400);
    }
    const target = await db.prepare('SELECT id, email FROM users WHERE id = ?').bind(targetId).first();
    if (!target) {
      return json({ ok: false, success: false, error: 'المستخدم غير موجود.' }, 404);
    }
    if (targetId === 'admin1' || RESERVED_ADMIN_EMAILS.has(String(target.email || '').toLowerCase())) {
      return json({ ok: false, success: false, error: 'لا يمكن تغيير كلمة مرور حساب الإدارة الرئيسية من هنا.' }, 403);
    }
    const hashed = await sha256Hex(newPassword);
    try {
      await db
        .prepare('UPDATE users SET password = ?, password_hash = ? WHERE id = ?')
        .bind(hashed, hashed, targetId)
        .run();
    } catch {
      await db.prepare('UPDATE users SET password = ? WHERE id = ?').bind(hashed, targetId).run();
    }
    return json({ ok: true, success: true, message: 'تم تغيير كلمة المرور بنجاح' });
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ أثناء تغيير كلمة المرور.' }, 500);
  }
}

export async function onRequest() {
  return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
}
