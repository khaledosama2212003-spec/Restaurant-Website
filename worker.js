const ALLOWED_IMAGE_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
]);

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_MENU_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_WELCOME_MESSAGE = 'أهلا بيك في مطعم النمر';
const DEFAULT_NAME_AR = 'مطعم النمر';
const DEFAULT_NAME_EN = 'Al-Nimr Restaurant';

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const codeA = i < a.length ? a.charCodeAt(i) : 0;
    const codeB = i < b.length ? b.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(password, salt) {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`${salt}:${password}`));
  return bytesToHex(new Uint8Array(digest));
}

async function createSaltedPasswordHash(password) {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const hash = await hashPassword(password, salt);
  return `${salt}:${hash}`;
}

async function verifySaltedPasswordHash(password, storedValue) {
  if (typeof storedValue !== 'string' || !storedValue.includes(':')) return false;
  const [salt, expectedHash] = storedValue.split(':');
  if (!salt || !expectedHash) return false;
  const computed = await hashPassword(password, salt);
  return constantTimeEqual(computed, expectedHash);
}

function normalizeImageMime(mime) {
  const clean = String(mime || '').split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  return clean;
}

function parseDataUrl(dataUrl, maxBytes = MAX_LOGO_BYTES) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const contentType = normalizeImageMime(match[1]);
  const ext = ALLOWED_IMAGE_TYPES.get(contentType);
  if (!ext) return null;
  const bin = atob(match[2]);
  if (bin.length === 0 || bin.length > maxBytes) return null;
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return { contentType, ext, bytes };
}

async function extractUploadedFile(file, maxBytes) {
  if (!file || typeof file !== 'object' || typeof file.arrayBuffer !== 'function') {
    return { ok: false, error: 'لم يتم إرفاق ملف صورة صالح.' };
  }
  const contentType = normalizeImageMime(file.type);
  const ext = ALLOWED_IMAGE_TYPES.get(contentType);
  if (!ext) {
    return { ok: false, error: 'نوع الملف غير مدعوم. المسموح فقط: PNG, JPG, WEBP.' };
  }
  const buf = await file.arrayBuffer();
  if (buf.byteLength === 0) {
    return { ok: false, error: 'ملف الصورة فارغ.' };
  }
  if (buf.byteLength > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `حجم الصورة يتجاوز الحد الأقصى (${limitMb}MB).` };
  }
  return { ok: true, contentType, ext, bytes: new Uint8Array(buf) };
}

async function getJwtSecret(env) {
  const envSecret =
    (typeof env.JWT_SECRET === 'string' && env.JWT_SECRET.trim()) ||
    (typeof env.ADMIN_API_TOKEN === 'string' && env.ADMIN_API_TOKEN.trim()) ||
    '';
  if (envSecret) return envSecret;

  if (!env.IMAGES) return null;
  const r2Key = '.jwt_signing_key';
  try {
    const existing = await env.IMAGES.get(r2Key);
    if (existing) {
      const val = (await existing.text()).trim();
      if (val.length >= 32) return val;
    }
    const randomBytes = new Uint8Array(32);
    crypto.getRandomValues(randomBytes);
    const generated = bytesToHex(randomBytes);
    await env.IMAGES.put(r2Key, generated, {
      httpMetadata: { contentType: 'text/plain' },
    });
    return generated;
  } catch {
    return null;
  }
}

async function signJwt(payload, secret, expiresInSeconds = 60 * 60 * 24 * 30) {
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

async function verifyJwt(token, secret) {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  let validSig = false;
  try {
    validSig = await crypto.subtle.verify(
      'HMAC',
      key,
      fromBase64Url(sigB64),
      encoder.encode(`${headerB64}.${payloadB64}`)
    );
  } catch {
    return null;
  }
  if (!validSig) return null;
  try {
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function extractBearer(request) {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

async function ensureAdminsTable(env) {
  if (!env.DB) return null;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS admins (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      password_hash TEXT,
      created_at INTEGER
    )`
  ).run();

  const countRow = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM admins').first();
  const count = Number(countRow?.cnt || 0);
  if (count === 0) {
    const defaultEmail = String(env.ADMIN_EMAIL || 'admin@alnimr.com').trim().toLowerCase();
    const seedSecret = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
    if (seedSecret) {
      const hashed = await createSaltedPasswordHash(seedSecret);
      await env.DB.prepare(
        `INSERT OR IGNORE INTO admins (id, email, password_hash, created_at) VALUES ('admin1', ?, ?, ?)`
      )
        .bind(defaultEmail, hashed, Date.now())
        .run();
    }
  }
  return true;
}

async function authenticateRequest(request, env) {
  const token = extractBearer(request);
  if (!token) return null;

  const configuredToken = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
  if (configuredToken && constantTimeEqual(token, configuredToken)) {
    const adminEmail = String(env.ADMIN_EMAIL || 'admin@alnimr.com').trim().toLowerCase();
    return { uid: 'admin1', email: adminEmail, name: 'Admin', role: 'admin', provider: 'token' };
  }

  const secret = await getJwtSecret(env);
  const payload = await verifyJwt(token, secret);
  if (!payload || !payload.uid) return null;
  return {
    uid: String(payload.uid),
    email: String(payload.email || ''),
    name: String(payload.name || ''),
    role: String(payload.role || 'customer'),
    provider: String(payload.provider || 'email'),
  };
}

async function isAuthorizedAdmin(request, env) {
  const user = await authenticateRequest(request, env);
  return Boolean(user && user.role === 'admin');
}

const DEFAULT_SETTINGS_FALLBACK = {
  restaurant_name: DEFAULT_NAME_AR,
  restaurant_name_en: DEFAULT_NAME_EN,
  logo_url: null,
  logo_key: null,
  icon_192_key: null,
  icon_512_key: null,
  welcome_message: DEFAULT_WELCOME_MESSAGE,
  branding_version: 1,
  hotline: '12554',
  whatsapp_number: '+201000000000',
  address: '',
  updated_at: '',
};

async function readSettingsRow(db) {
  if (!db) {
    return { ...DEFAULT_SETTINGS_FALLBACK, updated_at: new Date().toISOString() };
  }
  try {
    const row = await db
      .prepare(
        `SELECT restaurant_name, restaurant_name_en, logo_url, logo_key, icon_192_key, icon_512_key,
                welcome_message, branding_version, hotline, whatsapp_number, address, updated_at
         FROM settings WHERE id = 1`
      )
      .first();
    return row || { ...DEFAULT_SETTINGS_FALLBACK, updated_at: new Date().toISOString() };
  } catch {
    return { ...DEFAULT_SETTINGS_FALLBACK, updated_at: new Date().toISOString() };
  }
}

async function deleteR2Keys(imagesBucket, keys) {
  if (!imagesBucket) return;
  const unique = new Set(keys.filter((k) => k && SAFE_KEY_PATTERN.test(k)));
  for (const key of unique) {
    try {
      await imagesBucket.delete(key);
    } catch {
      // ignore R2 delete failure on stale key
    }
  }
}

async function serveBrandingAsset(request, env, mode) {
  const settings = await readSettingsRow(env.DB);
  const candidateKeys = [];

  if (mode === '192' && settings.icon_192_key) candidateKeys.push(settings.icon_192_key);
  if (mode === '512' && settings.icon_512_key) candidateKeys.push(settings.icon_512_key);
  if (settings.logo_key) candidateKeys.push(settings.logo_key);
  if (typeof settings.logo_url === 'string' && settings.logo_url.startsWith('/api/images/')) {
    const extracted = decodeURIComponent(settings.logo_url.slice('/api/images/'.length).split('?')[0]);
    if (SAFE_KEY_PATTERN.test(extracted)) candidateKeys.push(extracted);
  }

  if (env.IMAGES) {
    for (const key of candidateKeys) {
      if (!key || !SAFE_KEY_PATTERN.test(key)) continue;
      const obj = await env.IMAGES.get(key);
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': obj.httpMetadata?.contentType || 'image/png',
            'Cache-Control': 'no-cache, must-revalidate',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
    }
  }

  const fallbackPath = mode === '192' ? '/pwa-192x192.png' : '/pwa-512x512.png';
  const assetRes = await env.ASSETS.fetch(new Request(new URL(fallbackPath, request.url)));
  return new Response(assetRes.body, {
    status: assetRes.status,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-cache, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    // 0. Dynamic PWA Manifest from D1 Settings (Never statically cached)
    if (pathname === '/manifest.json' && request.method === 'GET') {
      const settings = await readSettingsRow(env.DB);
      const restaurantName = settings.restaurant_name || DEFAULT_NAME_AR;
      const ver = Number(settings.branding_version || 1);
      const manifest = {
        id: '/',
        name: restaurantName,
        short_name: restaurantName,
        description: settings.welcome_message || restaurantName,
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        theme_color: '#000000',
        background_color: '#000000',
        icons: [
          {
            src: `/api/branding/icon-192?v=${ver}`,
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: `/api/branding/icon-512?v=${ver}`,
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      };

      return new Response(JSON.stringify(manifest), {
        status: 200,
        headers: {
          'Content-Type': 'application/manifest+json; charset=utf-8',
          'Cache-Control': 'no-cache, must-revalidate',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    if (pathname.startsWith('/api/')) {
      // 1. Health Check
      if ((pathname === '/api/' || pathname === '/api/health') && request.method === 'GET') {
        return jsonResponse({
          ok: true,
          db: Boolean(env.DB),
          r2: Boolean(env.IMAGES),
        });
      }

      // 2. Dynamic Branding Logo & Icons (Served from R2 settings.logo_key)
      if (pathname === '/api/branding/logo' && request.method === 'GET') {
        return serveBrandingAsset(request, env, 'logo');
      }
      if (pathname === '/api/branding/icon-192' && request.method === 'GET') {
        return serveBrandingAsset(request, env, '192');
      }
      if (pathname === '/api/branding/icon-512' && request.method === 'GET') {
        return serveBrandingAsset(request, env, '512');
      }

      // 3. Public Settings Endpoint (SELECT from settings WHERE id=1)
      if (pathname === '/api/settings/public' && request.method === 'GET') {
        const s = await readSettingsRow(env.DB);
        return jsonResponse(
          {
            ok: true,
            welcome_message: s.welcome_message || DEFAULT_WELCOME_MESSAGE,
            restaurant_name: s.restaurant_name || DEFAULT_NAME_AR,
            restaurant_name_en: s.restaurant_name_en || DEFAULT_NAME_EN,
            logo_url: s.logo_url || '',
            branding_version: Number(s.branding_version || 1),
            hotline: s.hotline || '12554',
            whatsapp_number: s.whatsapp_number || '+201000000000',
            address: s.address || '',
            updated_at: s.updated_at || null,
          },
          200,
          { 'Cache-Control': 'no-cache, must-revalidate' }
        );
      }

      // 4. Auth Endpoints (Register / Login / Logout / Me / Guest / Google)
      if (pathname === '/api/auth/register' && request.method === 'POST') {
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const name = String(body.name || '').trim() || email.split('@')[0] || 'عميل';
        if (!EMAIL_PATTERN.test(email)) {
          return jsonResponse({ ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
        }
        if (password.length < 4) {
          return jsonResponse({ ok: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' }, 400);
        }
        const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (existing) {
          return jsonResponse({ ok: false, error: 'هذا البريد الإلكتروني مسجل بالفعل.' }, 409);
        }
        const saltBytes = new Uint8Array(16);
        crypto.getRandomValues(saltBytes);
        const salt = bytesToHex(saltBytes);
        const passwordHash = await hashPassword(password, salt);
        const id = `usr_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const createdAt = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO users (id, email, password_hash, password_salt, name, role, provider, created_at)
           VALUES (?, ?, ?, ?, ?, 'customer', 'email', ?)`
        )
          .bind(id, email, passwordHash, salt, name, createdAt)
          .run();

        const secret = await getJwtSecret(env);
        const token = await signJwt({ uid: id, email, name, role: 'customer', provider: 'email' }, secret);
        return jsonResponse(
          {
            ok: true,
            token,
            user: { uid: id, email, name, role: 'customer', provider: 'email' },
          },
          201
        );
      }

      if (pathname === '/api/auth/login' && request.method === 'POST') {
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!email || !password) {
          return jsonResponse({ ok: false, error: 'البريد الإلكتروني وكلمة المرور مطلوبان.' }, 400);
        }

        // 4a. Check D1 `admins` table first
        try {
          await ensureAdminsTable(env);
          const adminRow = await env.DB.prepare(
            'SELECT id, email, password_hash FROM admins WHERE lower(email) = ?'
          )
            .bind(email)
            .first();

          if (adminRow && adminRow.password_hash) {
            const validAdmin = await verifySaltedPasswordHash(password, adminRow.password_hash);
            if (!validAdmin) {
              return jsonResponse({ ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' }, 401);
            }
            const secret = await getJwtSecret(env);
            const userObj = {
              uid: adminRow.id,
              email: adminRow.email,
              name: 'الإدارة',
              role: 'admin',
              provider: 'email',
            };
            const token = await signJwt(userObj, secret);
            return jsonResponse({ ok: true, token, user: userObj });
          }

          // Initial fallback if admin credentials match configured env ADMIN_EMAIL + ADMIN_API_TOKEN
          const envAdminEmail = String(env.ADMIN_EMAIL || 'admin@alnimr.com').trim().toLowerCase();
          const envAdminToken = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
          if (envAdminToken && email === envAdminEmail && constantTimeEqual(password, envAdminToken)) {
            const secret = await getJwtSecret(env);
            const userObj = {
              uid: 'admin1',
              email: envAdminEmail,
              name: 'الإدارة',
              role: 'admin',
              provider: 'email',
            };
            const token = await signJwt(userObj, secret);
            return jsonResponse({ ok: true, token, user: userObj });
          }
        } catch {
          // continue to users table check
        }

        // 4b. Check standard users table (customers / cashiers / delivery)
        let row = null;
        try {
          row = await env.DB.prepare(
            'SELECT id, email, password_hash, password_salt, name, role, provider FROM users WHERE email = ?'
          )
            .bind(email)
            .first();
        } catch {
          row = null;
        }

        if (row && row.password_hash && row.password_salt) {
          const computed = await hashPassword(password, row.password_salt);
          if (!constantTimeEqual(computed, row.password_hash)) {
            return jsonResponse({ ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' }, 401);
          }
          const secret = await getJwtSecret(env);
          const userObj = {
            uid: row.id,
            email: row.email,
            name: row.name,
            role: row.role || 'customer',
            provider: row.provider || 'email',
          };
          const token = await signJwt(userObj, secret);
          return jsonResponse({ ok: true, token, user: userObj });
        }

        return jsonResponse({ ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' }, 401);
      }

      if (pathname === '/api/auth/guest' && request.method === 'POST') {
        const secret = await getJwtSecret(env);
        if (!secret) return jsonResponse({ ok: false, error: 'Auth secret not configured' }, 503);
        const guestUid = `guest_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const token = await signJwt(
          { uid: guestUid, email: '', name: 'ضيف', role: 'guest', provider: 'guest' },
          secret,
          60 * 60 * 24 * 7
        );
        return jsonResponse({ ok: true, token, uid: guestUid });
      }

      if (pathname === '/api/auth/logout' && request.method === 'POST') {
        return jsonResponse({ ok: true });
      }

      if (pathname === '/api/auth/me' && request.method === 'GET') {
        const user = await authenticateRequest(request, env);
        if (!user) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        return jsonResponse({ ok: true, user });
      }

      // 4c. Admin Account Credentials Read & Update (D1 admins table)
      if (pathname === '/api/admin/credentials' && request.method === 'GET') {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        let email = String(env.ADMIN_EMAIL || 'admin@alnimr.com').trim().toLowerCase();
        if (env.DB) {
          try {
            await ensureAdminsTable(env);
            const row = await env.DB.prepare("SELECT email FROM admins WHERE id = 'admin1'").first();
            if (row?.email) email = String(row.email);
          } catch {
            // fallback to default
          }
        }
        return jsonResponse({ ok: true, email });
      }

      if (pathname === '/api/admin/change-credentials' && request.method === 'POST') {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, success: false, error: 'Database is not configured' }, 503);
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, success: false, error: 'Invalid JSON body' }, 400);
        }

        const currentPassword = String(body.currentPassword || '');
        const newEmail = String(body.newEmail || '').trim().toLowerCase();
        const newPassword = String(body.newPassword || '');
        const confirmPassword = String(body.confirmPassword || '');

        if (!EMAIL_PATTERN.test(newEmail)) {
          return jsonResponse(
            { ok: false, success: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' },
            400
          );
        }
        if (newPassword.length < 8) {
          return jsonResponse(
            { ok: false, success: false, error: 'كلمة السر الجديدة يجب أن تكون 8 أحرف على الأقل.' },
            400
          );
        }
        if (newPassword !== confirmPassword) {
          return jsonResponse(
            { ok: false, success: false, error: 'تأكيد كلمة السر الجديدة غير متطابق.' },
            400
          );
        }
        if (!currentPassword) {
          return jsonResponse(
            { ok: false, success: false, error: 'يرجى إدخال كلمة السر الحالية.' },
            400
          );
        }

        await ensureAdminsTable(env);
        const existingAdmin = await env.DB.prepare(
          "SELECT id, email, password_hash FROM admins WHERE id = 'admin1'"
        ).first();

        const configuredToken = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
        const tokenMatches = Boolean(configuredToken && constantTimeEqual(currentPassword, configuredToken));
        const hashMatches = Boolean(
          existingAdmin?.password_hash &&
            (await verifySaltedPasswordHash(currentPassword, existingAdmin.password_hash))
        );

        if (!tokenMatches && !hashMatches) {
          return jsonResponse(
            { ok: false, success: false, error: 'كلمة السر الحالية غير صحيحة.' },
            401
          );
        }

        const nextHashed = await createSaltedPasswordHash(newPassword);
        if (existingAdmin) {
          await env.DB.prepare("UPDATE admins SET email = ?, password_hash = ? WHERE id = 'admin1'")
            .bind(newEmail, nextHashed)
            .run();
        } else {
          await env.DB.prepare(
            "INSERT INTO admins (id, email, password_hash, created_at) VALUES ('admin1', ?, ?, ?)"
          )
            .bind(newEmail, nextHashed, Date.now())
            .run();
        }

        return jsonResponse({
          ok: true,
          success: true,
          email: newEmail,
          message: 'تم تغيير بيانات الإدارة، سجل دخولك من جديد',
        });
      }

      if (pathname === '/api/auth/google' && request.method === 'GET') {
        const clientId = typeof env.GOOGLE_CLIENT_ID === 'string' ? env.GOOGLE_CLIENT_ID.trim() : '';
        const clientSecret =
          typeof env.GOOGLE_CLIENT_SECRET === 'string' ? env.GOOGLE_CLIENT_SECRET.trim() : '';
        const isCheck = url.searchParams.get('check') === '1';

        if (!clientId || !clientSecret) {
          if (isCheck || (request.headers.get('Accept') || '').includes('application/json')) {
            return jsonResponse(
              {
                ok: false,
                configured: false,
                error: 'التسجيل بجوجل هيشتغل بعد إضافة مفاتيح جوجل من الإعدادات',
              },
              503
            );
          }
          return Response.redirect(new URL('/?google_auth=not_configured', request.url).toString(), 302);
        }

        if (isCheck) {
          return jsonResponse({ ok: true, configured: true, url: '/api/auth/google' });
        }

        const secret = await getJwtSecret(env);
        const state = await signJwt({ nonce: crypto.randomUUID(), purpose: 'google_oauth' }, secret, 600);
        const redirectUri = `${url.origin}/api/auth/google/callback`;
        const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        authUrl.searchParams.set('client_id', clientId);
        authUrl.searchParams.set('redirect_uri', redirectUri);
        authUrl.searchParams.set('response_type', 'code');
        authUrl.searchParams.set('scope', 'openid email profile');
        authUrl.searchParams.set('state', state);
        authUrl.searchParams.set('prompt', 'select_account');
        return Response.redirect(authUrl.toString(), 302);
      }

      if (pathname === '/api/auth/google/callback' && request.method === 'GET') {
        const code = url.searchParams.get('code') || '';
        const state = url.searchParams.get('state') || '';
        const clientId = typeof env.GOOGLE_CLIENT_ID === 'string' ? env.GOOGLE_CLIENT_ID.trim() : '';
        const clientSecret =
          typeof env.GOOGLE_CLIENT_SECRET === 'string' ? env.GOOGLE_CLIENT_SECRET.trim() : '';

        if (!code || !state || !clientId || !clientSecret) {
          return Response.redirect(new URL('/?google_auth=failed', request.url).toString(), 302);
        }

        const secret = await getJwtSecret(env);
        const verifiedState = await verifyJwt(state, secret);
        if (!verifiedState || verifiedState.purpose !== 'google_oauth') {
          return Response.redirect(new URL('/?google_auth=invalid_state', request.url).toString(), 302);
        }

        const redirectUri = `${url.origin}/api/auth/google/callback`;
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }),
        });
        if (!tokenRes.ok) {
          return Response.redirect(new URL('/?google_auth=token_error', request.url).toString(), 302);
        }
        const tokenJson = await tokenRes.json();
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        if (!userInfoRes.ok) {
          return Response.redirect(new URL('/?google_auth=profile_error', request.url).toString(), 302);
        }
        const profile = await userInfoRes.json();
        const email = String(profile.email || '').trim().toLowerCase();
        const name = String(profile.name || email.split('@')[0] || 'عميل جوجل').trim();
        const avatarUrl = profile.picture ? String(profile.picture) : null;
        if (!email) {
          return Response.redirect(new URL('/?google_auth=no_email', request.url).toString(), 302);
        }

        let uid = `usr_g_${crypto.randomUUID().slice(0, 8)}`;
        let role = 'customer';
        if (env.DB) {
          try {
            const existing = await env.DB.prepare('SELECT id, role FROM users WHERE email = ?')
              .bind(email)
              .first();
            if (existing) {
              uid = existing.id;
              role = existing.role || 'customer';
              await env.DB.prepare('UPDATE users SET name = ?, provider = ?, avatar_url = ? WHERE id = ?')
                .bind(name, 'google', avatarUrl, uid)
                .run();
            } else {
              await env.DB.prepare(
                `INSERT INTO users (id, email, name, role, provider, avatar_url, created_at)
                 VALUES (?, ?, ?, 'customer', 'google', ?, ?)`
              )
                .bind(uid, email, name, avatarUrl, new Date().toISOString())
                .run();
            }
          } catch {
            // Continue with signed JWT if users table is absent
          }
        }

        const sessionToken = await signJwt(
          { uid, email, name, role, provider: 'google', avatarUrl },
          secret
        );
        return Response.redirect(
          new URL(`/?token=${encodeURIComponent(sessionToken)}`, request.url).toString(),
          302
        );
      }

      // 5. Admin Branding Upload & Delete (Supports multipart/form-data + JSON)
      if (pathname === '/api/admin/branding' && request.method === 'POST') {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, success: false, error: 'Database is not configured' }, 503);
        }

        const existing = await readSettingsRow(env.DB);
        const contentType = (request.headers.get('Content-Type') || '').toLowerCase();

        let restaurantName = existing.restaurant_name || DEFAULT_NAME_AR;
        let restaurantNameEn = existing.restaurant_name_en || DEFAULT_NAME_EN;
        let restoreDefault = false;
        let nextLogoUrl = existing.logo_url || '';
        let nextLogoKey = existing.logo_key || '';
        let next192Key = existing.icon_192_key || '';
        let next512Key = existing.icon_512_key || '';
        const keysToDelete = [];

        if (contentType.includes('multipart/form-data')) {
          let form;
          try {
            form = await request.formData();
          } catch {
            return jsonResponse({ ok: false, success: false, error: 'Invalid FormData' }, 400);
          }

          const formName = form.get('restaurantName');
          const formNameEn = form.get('restaurantNameEn');
          if (typeof formName === 'string' && formName.trim()) restaurantName = formName.trim();
          if (typeof formNameEn === 'string' && formNameEn.trim()) restaurantNameEn = formNameEn.trim();
          restoreDefault = form.get('restoreDefault') === 'true';

          const logoFile = form.get('logo');
          if (logoFile && typeof logoFile === 'object' && typeof logoFile.arrayBuffer === 'function') {
            if (!env.IMAGES) {
              return jsonResponse(
                { ok: false, success: false, error: 'R2 image storage is not configured' },
                503
              );
            }
            const extracted = await extractUploadedFile(logoFile, MAX_LOGO_BYTES);
            if (!extracted.ok) {
              return jsonResponse({ ok: false, success: false, error: extracted.error }, 400);
            }
            const ts = Date.now();
            const newLogoKey = `logo-${ts}.${extracted.ext}`;
            await env.IMAGES.put(newLogoKey, extracted.bytes, {
              httpMetadata: { contentType: extracted.contentType },
            });
            if (existing.logo_key && existing.logo_key !== newLogoKey) keysToDelete.push(existing.logo_key);
            nextLogoKey = newLogoKey;
            nextLogoUrl = `/api/images/${newLogoKey}`;

            const icon192File = form.get('icon192');
            if (icon192File && typeof icon192File === 'object' && typeof icon192File.arrayBuffer === 'function') {
              const ext192 = await extractUploadedFile(icon192File, MAX_LOGO_BYTES);
              if (ext192.ok) {
                const key192 = `icon-192-${ts}.${ext192.ext}`;
                await env.IMAGES.put(key192, ext192.bytes, {
                  httpMetadata: { contentType: ext192.contentType },
                });
                if (existing.icon_192_key && existing.icon_192_key !== key192) {
                  keysToDelete.push(existing.icon_192_key);
                }
                next192Key = key192;
              }
            } else {
              if (existing.icon_192_key && existing.icon_192_key !== newLogoKey) {
                keysToDelete.push(existing.icon_192_key);
              }
              next192Key = newLogoKey;
            }

            const icon512File = form.get('icon512');
            if (icon512File && typeof icon512File === 'object' && typeof icon512File.arrayBuffer === 'function') {
              const ext512 = await extractUploadedFile(icon512File, MAX_LOGO_BYTES);
              if (ext512.ok) {
                const key512 = `icon-512-${ts}.${ext512.ext}`;
                await env.IMAGES.put(key512, ext512.bytes, {
                  httpMetadata: { contentType: ext512.contentType },
                });
                if (existing.icon_512_key && existing.icon_512_key !== key512) {
                  keysToDelete.push(existing.icon_512_key);
                }
                next512Key = key512;
              }
            } else {
              if (existing.icon_512_key && existing.icon_512_key !== newLogoKey) {
                keysToDelete.push(existing.icon_512_key);
              }
              next512Key = newLogoKey;
            }
          }
        } else {
          let body;
          try {
            body = await request.json();
          } catch {
            return jsonResponse({ ok: false, success: false, error: 'Invalid request body' }, 400);
          }

          restaurantName =
            String(body.restaurantName || existing.restaurant_name || DEFAULT_NAME_AR).trim() ||
            DEFAULT_NAME_AR;
          restaurantNameEn =
            String(body.restaurantNameEn || existing.restaurant_name_en || DEFAULT_NAME_EN).trim() ||
            DEFAULT_NAME_EN;
          restoreDefault = Boolean(body.restoreDefault);

          if (!restoreDefault) {
            const ts = Date.now();
            const parsedLogo = body.logoDataUrl ? parseDataUrl(body.logoDataUrl, MAX_LOGO_BYTES) : null;
            if (body.logoDataUrl && !parsedLogo) {
              return jsonResponse(
                { ok: false, success: false, error: 'صورة الشعار يجب أن تكون PNG/JPG/WEBP وبحد أقصى 2MB.' },
                400
              );
            }
            if (parsedLogo && env.IMAGES) {
              const newLogoKey = `logo-${ts}.${parsedLogo.ext}`;
              await env.IMAGES.put(newLogoKey, parsedLogo.bytes, {
                httpMetadata: { contentType: parsedLogo.contentType },
              });
              if (existing.logo_key && existing.logo_key !== newLogoKey) keysToDelete.push(existing.logo_key);
              nextLogoKey = newLogoKey;
              nextLogoUrl = `/api/images/${newLogoKey}`;
              next192Key = newLogoKey;
              next512Key = newLogoKey;
            } else if (typeof body.logoUrl === 'string' && body.logoUrl.trim()) {
              const cleanUrl = body.logoUrl.trim().split('?')[0];
              if (
                cleanUrl.startsWith('/api/images/') ||
                cleanUrl.startsWith('https://') ||
                cleanUrl.startsWith('/')
              ) {
                nextLogoUrl = cleanUrl;
              }
            }

            const parsed192 = body.icon192DataUrl ? parseDataUrl(body.icon192DataUrl, MAX_LOGO_BYTES) : null;
            if (parsed192 && env.IMAGES) {
              const new192Key = `icon-192-${ts}.png`;
              await env.IMAGES.put(new192Key, parsed192.bytes, {
                httpMetadata: { contentType: 'image/png' },
              });
              if (existing.icon_192_key && existing.icon_192_key !== new192Key) {
                keysToDelete.push(existing.icon_192_key);
              }
              next192Key = new192Key;
            }

            const parsed512 = body.icon512DataUrl ? parseDataUrl(body.icon512DataUrl, MAX_LOGO_BYTES) : null;
            if (parsed512 && env.IMAGES) {
              const new512Key = `icon-512-${ts}.png`;
              await env.IMAGES.put(new512Key, parsed512.bytes, {
                httpMetadata: { contentType: 'image/png' },
              });
              if (existing.icon_512_key && existing.icon_512_key !== new512Key) {
                keysToDelete.push(existing.icon_512_key);
              }
              next512Key = new512Key;
            }
          }
        }

        if (restoreDefault) {
          if (existing.logo_key) keysToDelete.push(existing.logo_key);
          if (existing.icon_192_key) keysToDelete.push(existing.icon_192_key);
          if (existing.icon_512_key) keysToDelete.push(existing.icon_512_key);
          nextLogoUrl = '';
          nextLogoKey = '';
          next192Key = '';
          next512Key = '';
        }

        await deleteR2Keys(env.IMAGES, keysToDelete);

        await env.DB.prepare(`
          UPDATE settings SET
            restaurant_name = ?,
            restaurant_name_en = ?,
            logo_url = ?,
            logo_key = ?,
            icon_192_key = ?,
            icon_512_key = ?,
            branding_version = COALESCE(branding_version, 1) + 1,
            updated_at = datetime('now')
          WHERE id = 1
        `)
          .bind(restaurantName, restaurantNameEn, nextLogoUrl, nextLogoKey, next192Key, next512Key)
          .run();

        const updatedRow = await env.DB.prepare(
          'SELECT branding_version, logo_url FROM settings WHERE id = 1'
        ).first();
        const nextVersion = Number(updatedRow?.branding_version || Number(existing.branding_version || 1) + 1);

        return jsonResponse({
          ok: true,
          success: true,
          branding_version: nextVersion,
          restaurant_name: restaurantName,
          restaurant_name_en: restaurantNameEn,
          logo_url: updatedRow?.logo_url ?? nextLogoUrl,
          logo_key: nextLogoKey,
        });
      }

      if (pathname === '/api/admin/branding/logo' && request.method === 'DELETE') {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, success: false, error: 'Database is not configured' }, 503);
        }

        const existing = await readSettingsRow(env.DB);
        const keysToDelete = [existing.logo_key, existing.icon_192_key, existing.icon_512_key];
        if (typeof existing.logo_url === 'string' && existing.logo_url.startsWith('/api/images/')) {
          keysToDelete.push(decodeURIComponent(existing.logo_url.slice('/api/images/'.length).split('?')[0]));
        }
        await deleteR2Keys(env.IMAGES, keysToDelete);

        await env.DB.prepare(`
          UPDATE settings SET
            logo_url = '',
            logo_key = '',
            icon_192_key = '',
            icon_512_key = '',
            branding_version = COALESCE(branding_version, 1) + 1,
            updated_at = datetime('now')
          WHERE id = 1
        `).run();

        const updatedRow = await env.DB.prepare(
          'SELECT branding_version FROM settings WHERE id = 1'
        ).first();
        const nextVersion = Number(updatedRow?.branding_version || Number(existing.branding_version || 1) + 1);

        return jsonResponse({
          ok: true,
          success: true,
          logo_url: '',
          branding_version: nextVersion,
        });
      }

      // 6. Admin Settings Update (Welcome Message + Basic Info, increments branding_version)
      if (pathname === '/api/admin/settings' && (request.method === 'POST' || request.method === 'PUT')) {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const existing = await readSettingsRow(env.DB);
        const welcomeMessage =
          body.welcome_message !== undefined
            ? String(body.welcome_message).trim() || DEFAULT_WELCOME_MESSAGE
            : existing.welcome_message || DEFAULT_WELCOME_MESSAGE;
        const restaurantName =
          body.restaurant_name !== undefined
            ? String(body.restaurant_name).trim() || existing.restaurant_name
            : existing.restaurant_name;
        const restaurantNameEn =
          body.restaurant_name_en !== undefined
            ? String(body.restaurant_name_en).trim() || existing.restaurant_name_en
            : existing.restaurant_name_en;
        const hotline =
          body.hotline !== undefined
            ? String(body.hotline).trim() || existing.hotline
            : existing.hotline;
        const whatsapp =
          body.whatsapp_number !== undefined
            ? String(body.whatsapp_number).trim()
            : existing.whatsapp_number;
        const address =
          body.address !== undefined
            ? String(body.address).trim()
            : existing.address || '';
        const now = new Date().toISOString();

        await env.DB.prepare(`
          UPDATE settings SET
            welcome_message = ?,
            restaurant_name = ?,
            restaurant_name_en = ?,
            hotline = ?,
            whatsapp_number = ?,
            address = ?,
            branding_version = COALESCE(branding_version, 1) + 1,
            updated_at = ?
          WHERE id = 1
        `)
          .bind(welcomeMessage, restaurantName, restaurantNameEn, hotline, whatsapp, address, now)
          .run();

        const updatedRow = await env.DB.prepare(
          'SELECT branding_version FROM settings WHERE id = 1'
        ).first();

        return jsonResponse({
          ok: true,
          welcome_message: welcomeMessage,
          branding_version: Number(updatedRow?.branding_version || Number(existing.branding_version || 1) + 1),
          updatedAt: now,
        });
      }

      // 7. Public R2 Image Serve
      if (pathname.startsWith('/api/images/') && request.method === 'GET') {
        if (!env.IMAGES) {
          return jsonResponse({ ok: false, error: 'Image storage is not configured' }, 503);
        }
        const key = decodeURIComponent(pathname.slice('/api/images/'.length));
        if (!SAFE_KEY_PATTERN.test(key)) {
          return jsonResponse({ ok: false, error: 'Invalid image key' }, 400);
        }
        const obj = await env.IMAGES.get(key);
        if (!obj) {
          return jsonResponse({ ok: false, error: 'Image not found' }, 404);
        }
        const headers = new Headers();
        headers.set('Content-Type', obj.httpMetadata?.contentType || 'application/octet-stream');
        const isBrandAsset = key.startsWith('logo-') || key.startsWith('icon-');
        headers.set(
          'Cache-Control',
          isBrandAsset ? 'no-cache, must-revalidate' : 'public, max-age=31536000, immutable'
        );
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(obj.body, { headers });
      }

      // 8. Admin R2 Image Upload (Menu & Category Images: PNG/JPG/WEBP max 5MB, FormData or binary)
      if (pathname === '/api/images' && request.method === 'POST') {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
        }
        if (!env.IMAGES) {
          return jsonResponse({ ok: false, success: false, error: 'Image storage is not configured' }, 503);
        }

        const reqContentType = (request.headers.get('Content-Type') || '').toLowerCase();
        let fileBytes;
        let finalContentType;
        let ext;

        if (reqContentType.includes('multipart/form-data')) {
          let form;
          try {
            form = await request.formData();
          } catch {
            return jsonResponse({ ok: false, success: false, error: 'Invalid FormData' }, 400);
          }
          const uploaded = form.get('file') || form.get('image');
          const extracted = await extractUploadedFile(uploaded, MAX_MENU_IMAGE_BYTES);
          if (!extracted.ok) {
            return jsonResponse({ ok: false, success: false, error: extracted.error }, 400);
          }
          fileBytes = extracted.bytes;
          finalContentType = extracted.contentType;
          ext = extracted.ext;
        } else {
          finalContentType = normalizeImageMime(reqContentType);
          ext = ALLOWED_IMAGE_TYPES.get(finalContentType);
          if (!ext) {
            return jsonResponse(
              { ok: false, success: false, error: 'نوع الملف غير مدعوم. المسموح فقط: PNG, JPG, WEBP.' },
              400
            );
          }
          const buf = await request.arrayBuffer();
          if (buf.byteLength === 0 || buf.byteLength > MAX_MENU_IMAGE_BYTES) {
            return jsonResponse(
              { ok: false, success: false, error: 'حجم الصورة يجب ألا يتجاوز 5MB.' },
              400
            );
          }
          fileBytes = buf;
        }

        const key = `img-${Date.now()}-${crypto.randomUUID().slice(0, 6)}.${ext}`;
        await env.IMAGES.put(key, fileBytes, {
          httpMetadata: { contentType: finalContentType },
        });
        return jsonResponse({ ok: true, success: true, key, url: `/api/images/${key}` }, 201);
      }

      // 8b. Admin R2 Image Delete
      if (pathname.startsWith('/api/images/') && request.method === 'DELETE') {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
        }
        if (!env.IMAGES) {
          return jsonResponse({ ok: false, success: false, error: 'Image storage is not configured' }, 503);
        }
        const key = decodeURIComponent(pathname.slice('/api/images/'.length).split('?')[0]);
        if (!SAFE_KEY_PATTERN.test(key)) {
          return jsonResponse({ ok: false, success: false, error: 'Invalid image key' }, 400);
        }
        await env.IMAGES.delete(key);
        return jsonResponse({ ok: true, success: true, deleted: key });
      }

      // 9. Public Menu & Public Settings Read (SELECT from settings WHERE id=1)
      if (pathname === '/api/menu' && request.method === 'GET') {
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }
        const settingsRow = await readSettingsRow(env.DB);
        const itemsRes = await env.DB.prepare(
          'SELECT id, name, name_en, description, category, sell_price, image_url, is_available, sort_order FROM menu_items ORDER BY sort_order ASC'
        ).all();

        return jsonResponse({
          ok: true,
          settings: settingsRow,
          items: itemsRes.results || [],
        });
      }

      // 10. Legacy Admin Settings Update (PUT /api/settings -> UPDATE settings WHERE id=1)
      if (pathname === '/api/settings' && request.method === 'PUT') {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const existing = await readSettingsRow(env.DB);
        const restaurantName = String(body.restaurantName || existing.restaurant_name || DEFAULT_NAME_AR).trim();
        const restaurantNameEn = String(body.restaurantNameEn || existing.restaurant_name_en || DEFAULT_NAME_EN).trim() || DEFAULT_NAME_EN;
        const logoUrl = body.logoUrl !== undefined ? (body.logoUrl ? String(body.logoUrl).trim() : '') : existing.logo_url;
        const hotline = String(body.hotline ?? existing.hotline ?? '12554').trim();
        const whatsapp = String(body.whatsappNumber ?? existing.whatsapp_number ?? '').trim();
        const address = String(body.address ?? existing.address ?? '').trim();
        const welcomeMessage =
          body.welcomeMessage !== undefined
            ? String(body.welcomeMessage).trim() || DEFAULT_WELCOME_MESSAGE
            : existing.welcome_message || DEFAULT_WELCOME_MESSAGE;

        if (!restaurantName) {
          return jsonResponse({ ok: false, error: 'restaurantName is required' }, 400);
        }
        if (logoUrl && !logoUrl.startsWith('/') && !logoUrl.startsWith('https://') && !logoUrl.startsWith('data:image/')) {
          return jsonResponse({ ok: false, error: 'Invalid logoUrl format' }, 400);
        }

        const now = new Date().toISOString();
        await env.DB.prepare(`
          UPDATE settings SET
            restaurant_name = ?,
            restaurant_name_en = ?,
            logo_url = ?,
            welcome_message = ?,
            hotline = ?,
            whatsapp_number = ?,
            address = ?,
            branding_version = COALESCE(branding_version, 1) + 1,
            updated_at = ?
          WHERE id = 1
        `)
          .bind(
            restaurantName,
            restaurantNameEn,
            logoUrl,
            welcomeMessage,
            hotline,
            whatsapp,
            address,
            now
          )
          .run();

        const updatedRow = await env.DB.prepare(
          'SELECT branding_version FROM settings WHERE id = 1'
        ).first();

        return jsonResponse({
          ok: true,
          branding_version: Number(updatedRow?.branding_version || Number(existing.branding_version || 1) + 1),
          updatedAt: now,
        });
      }

      // 11. Admin Menu Item Upsert
      if (pathname === '/api/menu' && request.method === 'POST') {
        if (!(await isAuthorizedAdmin(request, env))) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const name = String(body.name || '').trim();
        const category = String(body.category || '').trim();
        const sellPrice = Number(body.sellPrice);
        const costPrice = body.costPrice !== undefined && body.costPrice !== null && body.costPrice !== ''
          ? Number(body.costPrice)
          : null;

        if (!name || !category || !Number.isFinite(sellPrice) || sellPrice <= 0) {
          return jsonResponse({ ok: false, error: 'Valid name, category, and positive sellPrice are required' }, 400);
        }
        if (costPrice !== null && (!Number.isFinite(costPrice) || costPrice < 0)) {
          return jsonResponse({ ok: false, error: 'Invalid costPrice' }, 400);
        }

        const id = body.id ? String(body.id).trim() : `item_${Date.now()}`;
        const now = new Date().toISOString();
        await env.DB.prepare(`
          INSERT INTO menu_items (id, name, name_en, description, category, sell_price, cost_price, image_url, is_available, sort_order, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            name_en = excluded.name_en,
            description = excluded.description,
            category = excluded.category,
            sell_price = excluded.sell_price,
            cost_price = excluded.cost_price,
            image_url = excluded.image_url,
            is_available = excluded.is_available,
            sort_order = excluded.sort_order,
            updated_at = excluded.updated_at
        `)
          .bind(
            id,
            name,
            body.nameEn ? String(body.nameEn).trim() : null,
            body.description ? String(body.description).trim() : null,
            category,
            sellPrice,
            costPrice,
            body.imageUrl ? String(body.imageUrl).trim() : null,
            body.isAvailable === false ? 0 : 1,
            Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
            now
          )
          .run();

        return jsonResponse({ ok: true, id, updatedAt: now }, 201);
      }

      // 12. Protected Orders Endpoints (Require valid user or admin token)
      if (pathname === '/api/orders' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const customerName = String(body.customerName || '').trim();
        const phone = String(body.phone || '').trim();
        const writtenAddress = String(body.writtenAddress || '').trim();
        const branchId = String(body.branchId || '').trim();
        const paymentMethod = String(body.paymentMethod || 'cash').trim();
        const items = Array.isArray(body.items) ? body.items : [];
        const subtotal = Number(body.subtotal);
        const deliveryFee = Number(body.deliveryFee || 0);
        const total = Number(body.total);

        if (
          !customerName ||
          !phone ||
          !writtenAddress ||
          !branchId ||
          items.length === 0 ||
          !Number.isFinite(subtotal) ||
          subtotal < 0 ||
          !Number.isFinite(deliveryFee) ||
          deliveryFee < 0 ||
          !Number.isFinite(total) ||
          total <= 0
        ) {
          return jsonResponse({ ok: false, error: 'Missing or invalid order fields' }, 400);
        }

        const id = `ord_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const code = String(body.code || `NM-${Math.floor(1000 + Math.random() * 9000)}`);
        const now = new Date().toISOString();

        await env.DB.prepare(`
          INSERT INTO orders (id, code, customer_uid, customer_name, phone, written_address, branch_id, items_json, subtotal, delivery_fee, total, payment_method, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)
        `)
          .bind(
            id,
            code,
            authUser.uid,
            customerName,
            phone,
            writtenAddress,
            branchId,
            JSON.stringify(items),
            subtotal,
            deliveryFee,
            total,
            paymentMethod,
            now,
            now
          )
          .run();

        return jsonResponse({ ok: true, id, code, createdAt: now }, 201);
      }

      if (pathname === '/api/orders' && request.method === 'GET') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }

        if (authUser.role === 'admin' || authUser.role === 'cashier') {
          const res = await env.DB.prepare(
            'SELECT id, code, customer_uid, customer_name, phone, written_address, branch_id, items_json, subtotal, delivery_fee, total, payment_method, status, created_at, updated_at FROM orders ORDER BY created_at DESC LIMIT 200'
          ).all();
          return jsonResponse({ ok: true, orders: res.results || [] });
        }

        const res = await env.DB.prepare(
          'SELECT id, code, customer_uid, customer_name, phone, written_address, branch_id, items_json, subtotal, delivery_fee, total, payment_method, status, created_at, updated_at FROM orders WHERE customer_uid = ? ORDER BY created_at DESC LIMIT 100'
        )
          .bind(authUser.uid)
          .all();
        return jsonResponse({ ok: true, orders: res.results || [] });
      }

      return jsonResponse({ ok: false, error: 'Endpoint not found' }, 404);
    }

    // Static Assets + SPA fallback
    const assetRes = await env.ASSETS.fetch(request);
    if (
      assetRes.status === 404 &&
      request.method === 'GET' &&
      (request.headers.get('Accept') || '').includes('text/html')
    ) {
      return env.ASSETS.fetch(new Request(new URL('/index.html', request.url), request));
    }
    return assetRes;
  },
};
