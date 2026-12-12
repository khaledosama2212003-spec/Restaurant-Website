const ALLOWED_IMAGE_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9._-]{1,120}$/;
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

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const contentType = match[1].toLowerCase();
  const ext = ALLOWED_IMAGE_TYPES.get(contentType);
  if (!ext) return null;
  const bin = atob(match[2]);
  if (bin.length === 0 || bin.length > MAX_IMAGE_BYTES) return null;
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return { contentType, ext, bytes };
}

async function getJwtSecret(env, db) {
  const envSecret =
    (typeof env.JWT_SECRET === 'string' && env.JWT_SECRET.trim()) ||
    (typeof env.ADMIN_API_TOKEN === 'string' && env.ADMIN_API_TOKEN.trim()) ||
    '';
  if (envSecret) return envSecret;

  if (!db) return null;
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS server_secrets (id TEXT PRIMARY KEY, value TEXT NOT NULL, created_at TEXT NOT NULL)'
  ).run();
  const row = await db.prepare('SELECT value FROM server_secrets WHERE id = ?').bind('jwt_secret').first();
  if (row?.value) return row.value;
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const generated = bytesToHex(randomBytes);
  await db
    .prepare('INSERT OR IGNORE INTO server_secrets (id, value, created_at) VALUES (?, ?, ?)')
    .bind('jwt_secret', generated, new Date().toISOString())
    .run();
  const finalRow = await db.prepare('SELECT value FROM server_secrets WHERE id = ?').bind('jwt_secret').first();
  return finalRow?.value || generated;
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

async function authenticateRequest(request, env, db) {
  const token = extractBearer(request);
  if (!token) return null;

  const configuredToken = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
  if (configuredToken && constantTimeEqual(token, configuredToken)) {
    return { uid: 'usr_admin_token', email: 'admin@elmotam.com', name: 'Admin', role: 'admin', provider: 'token' };
  }

  const secret = await getJwtSecret(env, db);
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

async function isAuthorizedAdmin(request, env, db) {
  const user = await authenticateRequest(request, env, db);
  return Boolean(user && user.role === 'admin');
}

async function ensureSchema(db) {
  if (!db) return;
  await db.batch([
    db.prepare(`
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
      )
    `),
    db.prepare(`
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
      )
    `),
    db.prepare(`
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
      )
    `),
    db.prepare(`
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
      )
    `),
  ]);

  const migrations = [
    `ALTER TABLE settings ADD COLUMN logo_key TEXT`,
    `ALTER TABLE settings ADD COLUMN icon_192_key TEXT`,
    `ALTER TABLE settings ADD COLUMN icon_512_key TEXT`,
    `ALTER TABLE settings ADD COLUMN welcome_message TEXT NOT NULL DEFAULT 'أهلا بيك في مطعم النمر'`,
    `ALTER TABLE settings ADD COLUMN branding_version INTEGER NOT NULL DEFAULT 1`,
    `ALTER TABLE orders ADD COLUMN customer_uid TEXT`,
  ];
  for (const sql of migrations) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }

  await db
    .prepare(
      `INSERT OR IGNORE INTO settings (id, restaurant_name, restaurant_name_en, welcome_message, branding_version, hotline, whatsapp_number, address, updated_at)
       VALUES (1, ?, ?, ?, 1, '12554', '+201000000000', '', ?)`
    )
    .bind(DEFAULT_NAME_AR, DEFAULT_NAME_EN, DEFAULT_WELCOME_MESSAGE, new Date().toISOString())
    .run();

  await db
    .prepare(
      `INSERT OR IGNORE INTO users (id, email, password_hash, password_salt, name, role, provider, created_at)
       VALUES ('usr_admin_owner', 'admin@elmotam.com', '9b765026bef06c7c2458934b6e3e74363cad12d22030ff5a9f144b298f06922e', 'nimr_init_2026_salt', 'الإدارة — مطعم النمر', 'admin', 'email', ?)`
    )
    .bind(new Date().toISOString())
    .run();
}

async function readSettingsRow(db) {
  if (!db) {
    return {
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
      updated_at: new Date().toISOString(),
    };
  }
  await ensureSchema(db);
  const row = await db.prepare('SELECT * FROM settings WHERE id = 1').first();
  return (
    row || {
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
      updated_at: new Date().toISOString(),
    }
  );
}

async function serveBrandingIcon(request, env, size) {
  const settings = await readSettingsRow(env.DB);
  const candidateKeys = [];

  if (size === 192 && settings.icon_192_key) candidateKeys.push(settings.icon_192_key);
  if (size === 512 && settings.icon_512_key) candidateKeys.push(settings.icon_512_key);
  if (settings.logo_key) candidateKeys.push(settings.logo_key);
  if (typeof settings.logo_url === 'string' && settings.logo_url.startsWith('/api/images/')) {
    const extracted = decodeURIComponent(settings.logo_url.slice('/api/images/'.length));
    if (SAFE_KEY_PATTERN.test(extracted)) candidateKeys.push(extracted);
  }
  candidateKeys.push(size === 192 ? 'default-icon-192.png' : 'default-icon-512.png', 'default-logo.png');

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

  const fallbackPath = size === 192 ? '/pwa-192x192.png' : '/pwa-512x512.png';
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
            src: '/api/branding/icon-192',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/api/branding/icon-512',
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

      // 2. Dynamic Branding Icons (192x192 & 512x512 PNG)
      if (pathname === '/api/branding/icon-192' && request.method === 'GET') {
        return serveBrandingIcon(request, env, 192);
      }
      if (pathname === '/api/branding/icon-512' && request.method === 'GET') {
        return serveBrandingIcon(request, env, 512);
      }

      // 3. Public Settings Endpoint (No auth required)
      if (pathname === '/api/settings/public' && request.method === 'GET') {
        const s = await readSettingsRow(env.DB);
        return jsonResponse(
          {
            ok: true,
            welcome_message: s.welcome_message || DEFAULT_WELCOME_MESSAGE,
            restaurant_name: s.restaurant_name || DEFAULT_NAME_AR,
            restaurant_name_en: s.restaurant_name_en || DEFAULT_NAME_EN,
            logo_url: s.logo_url || null,
            branding_version: Number(s.branding_version || 1),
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
        if (!email || !email.includes('@') || !email.includes('.')) {
          return jsonResponse({ ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
        }
        if (password.length < 4) {
          return jsonResponse({ ok: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' }, 400);
        }
        await ensureSchema(env.DB);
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

        const secret = await getJwtSecret(env, env.DB);
        const token = await signJwt({ uid: id, email, name, role: 'customer', provider: 'email' }, secret);
        return jsonResponse({
          ok: true,
          token,
          user: { uid: id, email, name, role: 'customer', provider: 'email' },
        }, 201);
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
        await ensureSchema(env.DB);
        const row = await env.DB.prepare(
          'SELECT id, email, password_hash, password_salt, name, role, provider FROM users WHERE email = ?'
        )
          .bind(email)
          .first();

        if (!row || !row.password_hash || !row.password_salt) {
          return jsonResponse({ ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' }, 401);
        }
        const computed = await hashPassword(password, row.password_salt);
        if (!constantTimeEqual(computed, row.password_hash)) {
          return jsonResponse({ ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' }, 401);
        }
        const secret = await getJwtSecret(env, env.DB);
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

      if (pathname === '/api/auth/guest' && request.method === 'POST') {
        const secret = await getJwtSecret(env, env.DB);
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
        const user = await authenticateRequest(request, env, env.DB);
        if (!user) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        return jsonResponse({ ok: true, user });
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

        const secret = await getJwtSecret(env, env.DB);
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

        const secret = await getJwtSecret(env, env.DB);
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
          await ensureSchema(env.DB);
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

      // 5. Admin Branding Upload & Update (Deletes old logo from R2 + increments branding_version)
      if (pathname === '/api/admin/branding' && request.method === 'POST') {
        if (!(await isAuthorizedAdmin(request, env, env.DB))) {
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
        const restaurantNameEn =
          String(body.restaurantNameEn || existing.restaurant_name_en || DEFAULT_NAME_EN).trim() ||
          DEFAULT_NAME_EN;
        const restoreDefault = Boolean(body.restoreDefault);

        let nextLogoUrl = existing.logo_url || null;
        let nextLogoKey = existing.logo_key || null;
        let next192Key = existing.icon_192_key || null;
        let next512Key = existing.icon_512_key || null;
        const keysToDelete = [];

        if (restoreDefault) {
          if (existing.logo_key) keysToDelete.push(existing.logo_key);
          if (existing.icon_192_key) keysToDelete.push(existing.icon_192_key);
          if (existing.icon_512_key) keysToDelete.push(existing.icon_512_key);
          nextLogoUrl = null;
          nextLogoKey = null;
          next192Key = null;
          next512Key = null;
        } else {
          const ts = Date.now();
          const rand = crypto.randomUUID().slice(0, 6);

          const parsedLogo = body.logoDataUrl ? parseDataUrl(body.logoDataUrl) : null;
          if (parsedLogo && env.IMAGES) {
            const newLogoKey = `brand_logo_${ts}_${rand}.${parsedLogo.ext}`;
            await env.IMAGES.put(newLogoKey, parsedLogo.bytes, {
              httpMetadata: { contentType: parsedLogo.contentType },
            });
            if (existing.logo_key) keysToDelete.push(existing.logo_key);
            nextLogoKey = newLogoKey;
            nextLogoUrl = `/api/images/${newLogoKey}`;
          } else if (typeof body.logoUrl === 'string' && body.logoUrl.trim()) {
            const cleanUrl = body.logoUrl.trim();
            if (
              cleanUrl.startsWith('/api/images/') ||
              cleanUrl.startsWith('https://') ||
              cleanUrl.startsWith('/')
            ) {
              nextLogoUrl = cleanUrl;
            }
          }

          const parsed192 = body.icon192DataUrl ? parseDataUrl(body.icon192DataUrl) : null;
          if (parsed192 && env.IMAGES) {
            const new192Key = `brand_192_${ts}_${rand}.png`;
            await env.IMAGES.put(new192Key, parsed192.bytes, {
              httpMetadata: { contentType: 'image/png' },
            });
            if (existing.icon_192_key) keysToDelete.push(existing.icon_192_key);
            next192Key = new192Key;
          }

          const parsed512 = body.icon512DataUrl ? parseDataUrl(body.icon512DataUrl) : null;
          if (parsed512 && env.IMAGES) {
            const new512Key = `brand_512_${ts}_${rand}.png`;
            await env.IMAGES.put(new512Key, parsed512.bytes, {
              httpMetadata: { contentType: 'image/png' },
            });
            if (existing.icon_512_key) keysToDelete.push(existing.icon_512_key);
            next512Key = new512Key;
          }
        }

        if (env.IMAGES && keysToDelete.length > 0) {
          for (const oldKey of keysToDelete) {
            if (oldKey && SAFE_KEY_PATTERN.test(oldKey)) {
              try {
                await env.IMAGES.delete(oldKey);
              } catch {
                // ignore delete error
              }
            }
          }
        }

        const now = new Date().toISOString();
        const nextVersion = Number(existing.branding_version || 1) + 1;

        await env.DB.prepare(`
          UPDATE settings SET
            restaurant_name = ?,
            restaurant_name_en = ?,
            logo_url = ?,
            logo_key = ?,
            icon_192_key = ?,
            icon_512_key = ?,
            branding_version = ?,
            updated_at = ?
          WHERE id = 1
        `)
          .bind(
            restaurantName,
            restaurantNameEn,
            nextLogoUrl,
            nextLogoKey,
            next192Key,
            next512Key,
            nextVersion,
            now
          )
          .run();

        return jsonResponse({
          ok: true,
          success: true,
          branding_version: nextVersion,
          restaurant_name: restaurantName,
          restaurant_name_en: restaurantNameEn,
          logo_url: nextLogoUrl,
        });
      }

      // 6. Admin Settings Update (Welcome Message + Basic Info)
      if (pathname === '/api/admin/settings' && (request.method === 'POST' || request.method === 'PUT')) {
        if (!(await isAuthorizedAdmin(request, env, env.DB))) {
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
        const now = new Date().toISOString();

        await env.DB.prepare(`
          UPDATE settings SET
            welcome_message = ?,
            restaurant_name = ?,
            restaurant_name_en = ?,
            hotline = ?,
            whatsapp_number = ?,
            updated_at = ?
          WHERE id = 1
        `)
          .bind(welcomeMessage, restaurantName, restaurantNameEn, hotline, whatsapp, now)
          .run();

        return jsonResponse({ ok: true, welcome_message: welcomeMessage, updatedAt: now });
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
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(obj.body, { headers });
      }

      // 8. Admin R2 Image Upload
      if (pathname === '/api/images' && request.method === 'POST') {
        if (!(await isAuthorizedAdmin(request, env, env.DB))) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.IMAGES) {
          return jsonResponse({ ok: false, error: 'Image storage is not configured' }, 503);
        }

        const contentType = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
        const ext = ALLOWED_IMAGE_TYPES.get(contentType);
        if (!ext) {
          return jsonResponse({ ok: false, error: 'Unsupported image type. Use PNG, JPG, or WEBP.' }, 400);
        }

        const buf = await request.arrayBuffer();
        if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) {
          return jsonResponse({ ok: false, error: 'Image must be between 1 byte and 2 MB.' }, 400);
        }

        const key = `img_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;
        await env.IMAGES.put(key, buf, {
          httpMetadata: { contentType },
        });
        return jsonResponse({ ok: true, key, url: `/api/images/${key}` }, 201);
      }

      // 9. Public Menu & Public Settings Read (No PII or Admin Secrets)
      if (pathname === '/api/menu' && request.method === 'GET') {
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }
        await ensureSchema(env.DB);
        const settingsRow = await env.DB.prepare(
          'SELECT restaurant_name, restaurant_name_en, logo_url, welcome_message, branding_version, hotline, whatsapp_number, address, updated_at FROM settings WHERE id = 1'
        ).first();
        const itemsRes = await env.DB.prepare(
          'SELECT id, name, name_en, description, category, sell_price, image_url, is_available, sort_order FROM menu_items ORDER BY sort_order ASC'
        ).all();

        return jsonResponse({
          ok: true,
          settings: settingsRow || null,
          items: itemsRes.results || [],
        });
      }

      // 10. Legacy Admin Settings Update (PUT /api/settings)
      if (pathname === '/api/settings' && request.method === 'PUT') {
        if (!(await isAuthorizedAdmin(request, env, env.DB))) {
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

        const restaurantName = String(body.restaurantName || '').trim();
        const restaurantNameEn = String(body.restaurantNameEn || '').trim() || DEFAULT_NAME_EN;
        const logoUrl = body.logoUrl ? String(body.logoUrl).trim() : null;
        const hotline = String(body.hotline || '12554').trim();
        const whatsapp = String(body.whatsappNumber || '').trim();
        const address = String(body.address || '').trim();
        const welcomeMessage =
          body.welcomeMessage !== undefined
            ? String(body.welcomeMessage).trim() || DEFAULT_WELCOME_MESSAGE
            : undefined;

        if (!restaurantName) {
          return jsonResponse({ ok: false, error: 'restaurantName is required' }, 400);
        }
        if (logoUrl && !logoUrl.startsWith('/') && !logoUrl.startsWith('https://') && !logoUrl.startsWith('data:image/')) {
          return jsonResponse({ ok: false, error: 'Invalid logoUrl format' }, 400);
        }

        await ensureSchema(env.DB);
        const now = new Date().toISOString();
        await env.DB.prepare(`
          INSERT INTO settings (id, restaurant_name, restaurant_name_en, logo_url, welcome_message, hotline, whatsapp_number, address, updated_at)
          VALUES (1, ?, ?, ?, COALESCE(?, 'أهلا بيك في مطعم النمر'), ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            restaurant_name = excluded.restaurant_name,
            restaurant_name_en = excluded.restaurant_name_en,
            logo_url = excluded.logo_url,
            welcome_message = COALESCE(?, settings.welcome_message),
            hotline = excluded.hotline,
            whatsapp_number = excluded.whatsapp_number,
            address = excluded.address,
            updated_at = excluded.updated_at
        `)
          .bind(
            restaurantName,
            restaurantNameEn,
            logoUrl,
            welcomeMessage ?? null,
            hotline,
            whatsapp,
            address,
            now,
            welcomeMessage ?? null
          )
          .run();

        return jsonResponse({ ok: true, updatedAt: now });
      }

      // 11. Admin Menu Item Upsert
      if (pathname === '/api/menu' && request.method === 'POST') {
        if (!(await isAuthorizedAdmin(request, env, env.DB))) {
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

        await ensureSchema(env.DB);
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
        const authUser = await authenticateRequest(request, env, env.DB);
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

        await ensureSchema(env.DB);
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
        const authUser = await authenticateRequest(request, env, env.DB);
        if (!authUser) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }
        await ensureSchema(env.DB);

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
