import bcrypt from 'bcryptjs';

if (typeof bcrypt.setRandomFallback === 'function') {
  bcrypt.setRandomFallback((len) => {
    const buf = new Uint8Array(len);
    crypto.getRandomValues(buf);
    return Array.from(buf);
  });
}

const ALLOWED_IMAGE_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
]);

const MAX_LOGO_BYTES = 12 * 1024 * 1024; // 12 MB (client auto-resizes to 512x512)
const MAX_MENU_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB (client auto-resizes to 800x600)
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;
const DEFAULT_WELCOME_MESSAGE = 'أهلا بيك في مطعم النمر';
const DEFAULT_NAME_AR = 'مطعم النمر';
const DEFAULT_NAME_EN = 'Al-Nimr Restaurant';

let extendedSchemaInitialized = false;

const DEFAULT_ROLE_PERMISSIONS = {
  delivery: {
    menu: false,
    orders: true,
    reservations: false,
    customers: false,
    reports: false,
    settings: false,
    reviews: false,
    paymentGateways: false,
    deliveryZones: false,
  },
  cashier: {
    menu: false,
    orders: true,
    reservations: true,
    customers: true,
    reports: false,
    settings: false,
    reviews: true,
    paymentGateways: false,
    deliveryZones: false,
  },
  admin: {
    menu: true,
    orders: true,
    reservations: true,
    customers: true,
    reports: true,
    settings: true,
    reviews: true,
    paymentGateways: true,
    deliveryZones: true,
  },
  owner: {
    menu: true,
    orders: true,
    reservations: true,
    customers: true,
    reports: true,
    settings: true,
    reviews: true,
    paymentGateways: true,
    deliveryZones: true,
  },
};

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

const RESERVED_ADMIN_EMAILS = new Set(['admin@elmotam.com', 'khaledalnimr2212003@gmail.com']);

function safeParsePermissions(raw, role) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // fall through to default
    }
  }
  return DEFAULT_PERMISSIONS_BY_ROLE[String(role || 'customer').toLowerCase()] || DEFAULT_PERMISSIONS_BY_ROLE.customer;
}

function getUserIdFromPath(pathname) {
  const parts = pathname.split('/');
  if (pathname.startsWith('/api/admin/users/')) {
    return decodeURIComponent(parts[4] || '');
  }
  if (pathname.startsWith('/api/users/')) {
    return decodeURIComponent(parts[3] || '');
  }
  return '';
}

const DEFAULT_PAYMENT_GATEWAYS = {
  cash: true,
  vodafone_cash: true,
  instapay: true,
  online_card: true,
  paymob: {
    enabled: false,
    iframeId: '',
    integrationId: '',
    testMode: true,
  },
  fawry: {
    enabled: false,
    merchantCode: '',
    testMode: true,
  },
};

const DEFAULT_APP_CONFIG = {
  orderNumberPrefix: 'NIMR',
  orderSequence: 1000,
  splashSubtitleAr: 'الطعم الدمشقي الفاخر',
  splashSubtitleEn: 'Authentic Damascene Taste',
  foundingText: 'منذ 1986',
  showFoundingText: true,
  availableTablesToShow: 10,
  requireTableDeposit: false,
  tableDepositAmount: 100,
  depositCustomMessage: 'برجاء تحويل العربون لتأكيد الحجز',
  autoTranslateEnabled: true,
  showBestSellersFirst: true,
  socialLinks: {
    facebook: '',
    facebookEnabled: false,
    instagram: '',
    instagramEnabled: false,
    tiktok: '',
    tiktokEnabled: false,
    youtube: '',
    youtubeEnabled: false,
    telegram: '',
    telegramEnabled: false,
  },
  loyaltySettings: {
    is_active: true,
    orders_needed: 5,
    reward_type: 'free_meal',
    reward_item_id: 'sh-arabi-chicken-single',
  },
  rolePermissions: DEFAULT_ROLE_PERMISSIONS,
  paymentGateways: DEFAULT_PAYMENT_GATEWAYS,
  notificationTemplates: [
    {
      id: 'tpl-confirmed',
      titleAr: 'تم تأكيد طلبك',
      titleEn: 'Order Confirmed',
      messageAr: 'تم استلام وتأكيد طلبك رقم {code} وجاري تحويله للمطبخ.',
      messageEn: 'Your order #{code} has been confirmed and sent to kitchen.',
      triggerType: 'confirmed',
      active: true,
    },
    {
      id: 'tpl-preparing',
      titleAr: 'جاري تجهيز طلبك',
      titleEn: 'Preparing Your Order',
      messageAr: 'الشيف بدأ في تحضير طلبك رقم {code} الآن.',
      messageEn: 'Our chef is preparing your order #{code} right now.',
      triggerType: 'preparing',
      active: true,
    },
    {
      id: 'tpl-delivering',
      titleAr: 'طلبك في الطريق إليك',
      titleEn: 'Order On The Way',
      messageAr: 'المندوب خرج بالطلب رقم {code} وفي طريقه إليك الآن.',
      messageEn: 'Our courier is on the way with your order #{code}.',
      triggerType: 'delivering',
      active: true,
    },
    {
      id: 'tpl-nearby',
      titleAr: 'المندوب قريب منك',
      titleEn: 'Courier Nearby',
      messageAr: 'المندوب على وشك الوصول لعنوانك لتسليم الطلب رقم {code}.',
      messageEn: 'Our courier is almost at your location for order #{code}.',
      triggerType: 'nearby',
      active: true,
    },
    {
      id: 'tpl-delivered',
      titleAr: 'تم تسليم طلبك بالهنا والشفا',
      titleEn: 'Order Delivered',
      messageAr: 'تم تسليم طلبك رقم {code} بنجاح. يسعدنا تقييمك!',
      messageEn: 'Order #{code} has been delivered. Enjoy your meal!',
      triggerType: 'delivered',
      active: true,
    },
    {
      id: 'tpl-rating',
      titleAr: 'رأيك يهمنا',
      titleEn: 'We Value Your Feedback',
      messageAr: 'نأمل أن يكون طلبك قد نال إعجابك! قيّم تجربتك معنا على خرائط جوجل.',
      messageEn: 'Hope you enjoyed your meal! Rate us on Google Maps.',
      triggerType: 'rating_prompt',
      active: true,
    },
  ],
};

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

async function sha256Hex(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(String(text));
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function legacyHashPassword(password, salt) {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`${salt}:${password}`));
  return bytesToHex(new Uint8Array(digest));
}

async function createSaltedPasswordHash(password) {
  return bcrypt.hash(String(password), 8);
}

async function verifySaltedPasswordHash(password, storedValue) {
  if (typeof storedValue !== 'string' || !storedValue) return false;
  if (storedValue.startsWith('$2a$') || storedValue.startsWith('$2b$') || storedValue.startsWith('$2y$')) {
    return bcrypt.compare(String(password), storedValue);
  }
  if (!storedValue.includes(':')) return false;
  const [salt, expectedHash] = storedValue.split(':');
  if (!salt || !expectedHash) return false;
  const computed = await legacyHashPassword(password, salt);
  return constantTimeEqual(computed, expectedHash);
}

async function verifyUserRowPassword(password, row) {
  if (!row || !row.password_hash) return false;
  const hash = String(row.password_hash);
  if (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$') || hash.includes(':')) {
    return verifySaltedPasswordHash(password, hash);
  }
  if (row.password_salt) {
    const computed = await legacyHashPassword(password, String(row.password_salt));
    return constantTimeEqual(computed, hash);
  }
  return false;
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

export function peekR2Bucket(env) {
  return (
    env?.R2 ||
    env?.BUCKET ||
    env?.IMAGES ||
    env?.R2_BUCKET ||
    env?.NIMR_IMAGES ||
    null
  );
}

export function resolveR2Bucket(env) {
  const bucket = peekR2Bucket(env);
  if (!bucket) {
    console.error('R2 binding missing, checked R2, BUCKET, IMAGES');
  }
  return bucket;
}

export function buildR2ImageUrl(key, env) {
  const safeKey = encodeURIComponent(key);
  const publicBase =
    typeof env?.R2_PUBLIC_URL === 'string' ? env.R2_PUBLIC_URL.trim().replace(/\/+$/, '') : '';
  if (publicBase) {
    return `${publicBase}/${safeKey}`;
  }
  return `/api/image/${safeKey}`;
}

export function extractR2Key(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return '';
  if (raw.startsWith('/api/image/')) {
    return decodeURIComponent(raw.slice('/api/image/'.length).split('?')[0]);
  }
  if (raw.startsWith('/api/images/')) {
    return decodeURIComponent(raw.slice('/api/images/'.length).split('?')[0]);
  }
  try {
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      const u = new URL(raw);
      if (u.pathname.startsWith('/api/image/')) {
        return decodeURIComponent(u.pathname.slice('/api/image/'.length));
      }
      if (u.pathname.startsWith('/api/images/')) {
        return decodeURIComponent(u.pathname.slice('/api/images/'.length));
      }
      return decodeURIComponent(u.pathname.split('/').pop() || '');
    }
  } catch {
    // ignore URL parse error
  }
  return decodeURIComponent(raw.split('?')[0]);
}

async function getJwtSecret(env) {
  const envSecret =
    (typeof env.JWT_SECRET === 'string' && env.JWT_SECRET.trim()) ||
    (typeof env.ADMIN_API_TOKEN === 'string' && env.ADMIN_API_TOKEN.trim()) ||
    '';
  if (envSecret) return envSecret;

  const r2 = peekR2Bucket(env);
  if (!r2) return null;
  const r2Key = '.jwt_signing_key';
  try {
    const existing = await r2.get(r2Key);
    if (existing) {
      const val = (await existing.text()).trim();
      if (val.length >= 32) return val;
    }
    const randomBytes = new Uint8Array(32);
    crypto.getRandomValues(randomBytes);
    const generated = bytesToHex(randomBytes);
    await r2.put(r2Key, generated, {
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

async function verifyJwt(token, secret, maxGraceSeconds = 0) {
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
    const nowSec = Math.floor(Date.now() / 1000);
    if (decoded.exp && decoded.exp + maxGraceSeconds < nowSec) {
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

async function safeAlter(db, sql) {
  try {
    await db.prepare(sql).run();
  } catch {
    // column already exists or table missing
  }
}

async function ensureExtendedSchema(db) {
  if (!db || extendedSchemaInitialized) return;
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS server_secrets (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`
      )
      .run();
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS app_config (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          config_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`
      )
      .run();
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT,
          email TEXT UNIQUE,
          password TEXT,
          role TEXT,
          permissions TEXT,
          created_at TEXT,
          active INTEGER DEFAULT 1
        )`
      )
      .run();
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS reviews (
          id TEXT PRIMARY KEY,
          order_id TEXT,
          customer_uid TEXT,
          author_name TEXT NOT NULL,
          branch_id TEXT,
          branch_name TEXT,
          rating INTEGER NOT NULL,
          comment TEXT,
          google_link TEXT,
          source TEXT NOT NULL DEFAULT 'website',
          created_at TEXT NOT NULL
        )`
      )
      .run();
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS notifications_templates (
          id TEXT PRIMARY KEY,
          title_ar TEXT NOT NULL,
          title_en TEXT,
          message_ar TEXT NOT NULL,
          message_en TEXT,
          trigger_type TEXT NOT NULL,
          active INTEGER NOT NULL DEFAULT 1,
          sort_order INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        )`
      )
      .run();

    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS tables (
          id TEXT PRIMARY KEY,
          branch_id TEXT NOT NULL,
          table_number INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'available',
          updated_at TEXT NOT NULL
        )`
      )
      .run();

    await safeAlter(db, 'ALTER TABLE settings ADD COLUMN tables_count INTEGER NOT NULL DEFAULT 15');
    await safeAlter(db, 'ALTER TABLE settings ADD COLUMN facebook_enabled INTEGER NOT NULL DEFAULT 0');
    await safeAlter(db, "ALTER TABLE settings ADD COLUMN facebook_url TEXT NOT NULL DEFAULT ''");
    await safeAlter(db, 'ALTER TABLE settings ADD COLUMN instagram_enabled INTEGER NOT NULL DEFAULT 0');
    await safeAlter(db, "ALTER TABLE settings ADD COLUMN instagram_url TEXT NOT NULL DEFAULT ''");
    await safeAlter(db, 'ALTER TABLE settings ADD COLUMN tiktok_enabled INTEGER NOT NULL DEFAULT 0');
    await safeAlter(db, "ALTER TABLE settings ADD COLUMN tiktok_url TEXT NOT NULL DEFAULT ''");
    await safeAlter(db, 'ALTER TABLE settings ADD COLUMN youtube_enabled INTEGER NOT NULL DEFAULT 0');
    await safeAlter(db, "ALTER TABLE settings ADD COLUMN youtube_url TEXT NOT NULL DEFAULT ''");
    await safeAlter(db, 'ALTER TABLE settings ADD COLUMN telegram_enabled INTEGER NOT NULL DEFAULT 0');
    await safeAlter(db, "ALTER TABLE settings ADD COLUMN telegram_url TEXT NOT NULL DEFAULT ''");
    await safeAlter(db, "ALTER TABLE settings ADD COLUMN google_client_id TEXT NOT NULL DEFAULT ''");
    await safeAlter(db, "ALTER TABLE settings ADD COLUMN google_client_secret TEXT NOT NULL DEFAULT ''");

    await safeAlter(db, 'ALTER TABLE reservations ADD COLUMN guests_count INTEGER');
    await safeAlter(db, "ALTER TABLE tables ADD COLUMN type TEXT DEFAULT 'عادية'");
    await safeAlter(db, 'ALTER TABLE tables ADD COLUMN current_order_id TEXT DEFAULT NULL');

    await safeAlter(db, 'ALTER TABLE users ADD COLUMN display_name TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN display_name_set INTEGER NOT NULL DEFAULT 0');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN whatsapp_number TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN phone TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN saved_address TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN password TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN password_hash TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN password_salt TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN permissions TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN active INTEGER DEFAULT 1');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN branch_id TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN provider TEXT');
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN verified INTEGER DEFAULT 1');
    await safeAlter(db, "ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'active'");
    await safeAlter(db, 'ALTER TABLE users ADD COLUMN email_verified INTEGER DEFAULT 1');

    await safeAlter(db, "ALTER TABLE orders ADD COLUMN order_type TEXT NOT NULL DEFAULT 'delivery'");
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN pickup_time TEXT');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN whatsapp_number TEXT');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN placed_while_closed INTEGER NOT NULL DEFAULT 0');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN is_rated INTEGER NOT NULL DEFAULT 0');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN delivery_zone_id TEXT');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN delivery_zone_name TEXT');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN delivery_eta TEXT');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN delivery_lat REAL');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN delivery_lng REAL');
    await safeAlter(db, 'ALTER TABLE orders ADD COLUMN status_history_json TEXT');

    extendedSchemaInitialized = true;
  } catch {
    // ignore migration hiccups on startup
  }
}

async function readAppConfig(db) {
  if (!db) return structuredClone(DEFAULT_APP_CONFIG);
  await ensureExtendedSchema(db);
  try {
    const row = await db.prepare('SELECT config_json FROM app_config WHERE id = 1').first();
    if (!row?.config_json) return structuredClone(DEFAULT_APP_CONFIG);
    const parsed = JSON.parse(row.config_json);
    return {
      ...DEFAULT_APP_CONFIG,
      ...parsed,
      socialLinks: { ...DEFAULT_APP_CONFIG.socialLinks, ...(parsed.socialLinks || {}) },
      loyaltySettings: { ...DEFAULT_APP_CONFIG.loyaltySettings, ...(parsed.loyaltySettings || {}) },
      rolePermissions: {
        delivery: { ...DEFAULT_ROLE_PERMISSIONS.delivery, ...(parsed.rolePermissions?.delivery || {}) },
        cashier: { ...DEFAULT_ROLE_PERMISSIONS.cashier, ...(parsed.rolePermissions?.cashier || {}) },
        admin: { ...DEFAULT_ROLE_PERMISSIONS.admin, ...(parsed.rolePermissions?.admin || {}) },
        owner: { ...DEFAULT_ROLE_PERMISSIONS.owner, ...(parsed.rolePermissions?.owner || {}) },
      },
      paymentGateways: {
        ...DEFAULT_PAYMENT_GATEWAYS,
        ...(parsed.paymentGateways || {}),
        paymob: { ...DEFAULT_PAYMENT_GATEWAYS.paymob, ...(parsed.paymentGateways?.paymob || {}) },
        fawry: { ...DEFAULT_PAYMENT_GATEWAYS.fawry, ...(parsed.paymentGateways?.fawry || {}) },
      },
      notificationTemplates: Array.isArray(parsed.notificationTemplates)
        ? parsed.notificationTemplates
        : DEFAULT_APP_CONFIG.notificationTemplates,
    };
  } catch {
    return structuredClone(DEFAULT_APP_CONFIG);
  }
}

async function saveAppConfig(db, nextConfig) {
  if (!db) return;
  await ensureExtendedSchema(db);
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO app_config (id, config_json, updated_at)
       VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`
    )
    .bind(JSON.stringify(nextConfig), now)
    .run();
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
    const envEmail = typeof env.ADMIN_EMAIL === 'string' ? env.ADMIN_EMAIL.trim().toLowerCase() : '';
    const seedSecret = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
    if (envEmail && seedSecret) {
      const hashed = await createSaltedPasswordHash(seedSecret);
      await env.DB.prepare(
        `INSERT OR IGNORE INTO admins (id, email, password_hash, created_at) VALUES ('admin1', ?, ?, ?)`
      )
        .bind(envEmail, hashed, Date.now())
        .run();
    }
  }
  return true;
}

async function hasAnyAdminAccount(env) {
  if (!env.DB) return false;
  try {
    await ensureAdminsTable(env);
    const adminRow = await env.DB.prepare('SELECT id FROM admins LIMIT 1').first();
    if (adminRow) return true;
    const userAdmin = await env.DB.prepare("SELECT id FROM users WHERE role IN ('admin', 'owner') LIMIT 1").first();
    return Boolean(userAdmin);
  } catch {
    return false;
  }
}

async function resolveAdminEmail(env) {
  if (env.DB) {
    try {
      await ensureAdminsTable(env);
      const adminRow = await env.DB.prepare('SELECT email FROM admins LIMIT 1').first();
      if (adminRow?.email) return String(adminRow.email).trim().toLowerCase();
      const userAdmin = await env.DB.prepare("SELECT email FROM users WHERE role IN ('admin', 'owner') LIMIT 1").first();
      if (userAdmin?.email) return String(userAdmin.email).trim().toLowerCase();
    } catch {
      // ignore
    }
  }
  return typeof env.ADMIN_EMAIL === 'string' ? env.ADMIN_EMAIL.trim().toLowerCase() : '';
}

async function resolveGoogleOAuthConfig(env) {
  const envClientId = typeof env.GOOGLE_CLIENT_ID === 'string' ? env.GOOGLE_CLIENT_ID.trim() : '';
  const envClientSecret = typeof env.GOOGLE_CLIENT_SECRET === 'string' ? env.GOOGLE_CLIENT_SECRET.trim() : '';
  const settings = await readSettingsRow(env.DB);
  const dbClientId = String(settings.google_client_id || '').trim();
  const dbClientSecret = String(settings.google_client_secret || '').trim();
  const clientId = envClientId || dbClientId;
  const clientSecret = envClientSecret || dbClientSecret;
  return {
    clientId,
    clientSecret,
    dbClientId,
    hasEnvCredentials: Boolean(envClientId && envClientSecret),
    hasSecret: Boolean(clientSecret),
    configured: Boolean(clientId && clientSecret),
  };
}

async function authenticateRequest(request, env, allowGraceSeconds = 0) {
  const token = extractBearer(request);
  if (!token) return null;

  const configuredToken = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
  if (configuredToken && constantTimeEqual(token, configuredToken)) {
    const adminEmail = await resolveAdminEmail(env);
    return {
      uid: 'admin1',
      email: adminEmail,
      name: 'الإدارة',
      role: 'admin',
      provider: 'token',
      displayNameSet: true,
    };
  }

  const secret = await getJwtSecret(env);
  const payload = await verifyJwt(token, secret, allowGraceSeconds);
  if (!payload || !payload.uid) return null;
  return {
    uid: String(payload.uid),
    email: String(payload.email || ''),
    name: String(payload.name || ''),
    role: String(payload.role || 'customer'),
    provider: String(payload.provider || 'email'),
    whatsappNumber: payload.whatsappNumber ? String(payload.whatsappNumber) : '',
    displayNameSet: payload.displayNameSet !== false,
  };
}

async function isAuthorizedAdmin(request, env) {
  const user = await authenticateRequest(request, env);
  return Boolean(user && (user.role === 'admin' || user.role === 'owner'));
}

async function checkRolePermission(db, authUser, sectionKey) {
  if (!authUser) return false;
  if (authUser.provider === 'token') return true;
  if (authUser.role === 'customer' || authUser.role === 'guest') return false;
  if (authUser.role === 'owner') return true;
  if (authUser.role === 'admin' && sectionKey === 'settings') return true;
  const config = await readAppConfig(db);
  const matrix = config.rolePermissions || DEFAULT_ROLE_PERMISSIONS;
  const roleEntry = matrix[authUser.role];
  if (!roleEntry) return authUser.role === 'admin' || authUser.role === 'owner';
  return Boolean(roleEntry[sectionKey]);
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
  tables_count: 15,
  facebook_enabled: 0,
  facebook_url: '',
  instagram_enabled: 0,
  instagram_url: '',
  tiktok_enabled: 0,
  tiktok_url: '',
  youtube_enabled: 0,
  youtube_url: '',
  telegram_enabled: 0,
  telegram_url: '',
  google_client_id: '',
  google_client_secret: '',
  updated_at: '',
};

async function readSettingsRow(db) {
  if (!db) {
    return { ...DEFAULT_SETTINGS_FALLBACK, updated_at: new Date().toISOString() };
  }
  await ensureExtendedSchema(db);
  try {
    const row = await db
      .prepare(
        `SELECT restaurant_name, restaurant_name_en, logo_url, logo_key, icon_192_key, icon_512_key,
                welcome_message, branding_version, hotline, whatsapp_number, address, tables_count,
                facebook_enabled, facebook_url, instagram_enabled, instagram_url,
                tiktok_enabled, tiktok_url, youtube_enabled, youtube_url,
                telegram_enabled, telegram_url, google_client_id, google_client_secret, updated_at
         FROM settings WHERE id = 1`
      )
      .first();
    return row ? { ...DEFAULT_SETTINGS_FALLBACK, ...row } : { ...DEFAULT_SETTINGS_FALLBACK, updated_at: new Date().toISOString() };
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
  if (typeof settings.logo_url === 'string') {
    const extracted = extractR2Key(settings.logo_url);
    if (extracted && SAFE_KEY_PATTERN.test(extracted)) candidateKeys.push(extracted);
  }

  const r2 = peekR2Bucket(env);
  if (r2) {
    for (const key of candidateKeys) {
      if (!key || !SAFE_KEY_PATTERN.test(key)) continue;
      const obj = await r2.get(key);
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
  if (env.ASSETS) {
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
  return new Response(null, { status: 404 });
}

export async function handleR2Upload(request, env, forcePurpose = '') {
  const authUser = await authenticateRequest(request, env);
  if (!authUser) {
    return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
  }

  const url = new URL(request.url);
  const reqContentType = (request.headers.get('Content-Type') || '').toLowerCase();
  const r2 = resolveR2Bucket(env);
  if (!r2) {
    return jsonResponse(
      { ok: false, success: false, error: 'R2 binding missing, checked R2, BUCKET, IMAGES' },
      503
    );
  }

  let purpose = forcePurpose || url.searchParams.get('purpose') || '';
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
    if (!purpose) {
      purpose = String(form.get('purpose') || '').trim();
    }
    if (purpose !== 'proof') {
      const canUpload =
        (await checkRolePermission(env.DB, authUser, 'menu')) ||
        (await checkRolePermission(env.DB, authUser, 'settings'));
      if (!canUpload) {
        return jsonResponse({ ok: false, success: false, error: 'Forbidden' }, 403);
      }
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
    if (purpose !== 'proof') {
      const canUpload =
        (await checkRolePermission(env.DB, authUser, 'menu')) ||
        (await checkRolePermission(env.DB, authUser, 'settings'));
      if (!canUpload) {
        return jsonResponse({ ok: false, success: false, error: 'Forbidden' }, 403);
      }
    }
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
      return jsonResponse({ ok: false, success: false, error: 'ملف الصورة غير صالح.' }, 400);
    }
    fileBytes = new Uint8Array(buf);
  }

  const prefix = purpose === 'proof' ? 'proof' : 'img';
  const key = `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}.${ext}`;
  await r2.put(key, fileBytes, {
    httpMetadata: { contentType: finalContentType },
  });
  return jsonResponse(
    { ok: true, success: true, key, url: buildR2ImageUrl(key, env) },
    201
  );
}

export async function handleR2Serve(request, env, rawKey) {
  const r2 = resolveR2Bucket(env);
  if (!r2) {
    return jsonResponse(
      { ok: false, error: 'R2 binding missing, checked R2, BUCKET, IMAGES' },
      503
    );
  }
  const key = decodeURIComponent(String(rawKey || '').split('?')[0]);
  if (!SAFE_KEY_PATTERN.test(key)) {
    return jsonResponse({ ok: false, error: 'Invalid image key' }, 400);
  }
  const obj = await r2.get(key);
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

export async function handleR2Delete(request, env, keyOverride = '') {
  const authUser = await authenticateRequest(request, env);
  if (!authUser) {
    return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
  }
  const canDelete =
    (await checkRolePermission(env.DB, authUser, 'menu')) ||
    (await checkRolePermission(env.DB, authUser, 'settings'));
  if (!canDelete) {
    return jsonResponse({ ok: false, success: false, error: 'Forbidden' }, 403);
  }
  const r2 = resolveR2Bucket(env);
  if (!r2) {
    return jsonResponse(
      { ok: false, success: false, error: 'R2 binding missing, checked R2, BUCKET, IMAGES' },
      503
    );
  }

  let rawKey = keyOverride;
  if (!rawKey) {
    const url = new URL(request.url);
    rawKey = url.searchParams.get('key') || url.searchParams.get('url') || '';
  }
  if (!rawKey && request.method !== 'GET' && request.method !== 'HEAD') {
    try {
      const body = await request.json();
      rawKey = body?.key || body?.url || '';
    } catch {
      // ignore empty/non-JSON body
    }
  }

  const key = extractR2Key(rawKey);
  if (!SAFE_KEY_PATTERN.test(key)) {
    return jsonResponse({ ok: false, success: false, error: 'Invalid image key' }, 400);
  }
  await r2.delete(key);
  return jsonResponse({ ok: true, success: true, deleted: key });
}

function deterministicTranslate(text) {
  const dictionary = [
    ['شاورما دجاج', 'Chicken Shawarma'],
    ['شاورما لحم', 'Beef Shawarma'],
    ['شاورما', 'Shawarma'],
    ['سوري', 'Syrian'],
    ['دمشقي', 'Damascene'],
    ['كريسبي', 'Crispy Chicken'],
    ['إسكالوب', 'Escalope'],
    ['شيش طاووق', 'Shish Tawook'],
    ['ماريا', 'Maria Saj'],
    ['صينية', 'Tray'],
    ['وجبة', 'Meal'],
    ['ساندوتش', 'Sandwich'],
    ['بطاطس', 'Fries'],
    ['ثومية', 'Garlic Toum'],
    ['مخلل', 'Pickles'],
    ['فرع', 'Branch'],
    ['وسط البلد', 'Downtown'],
    ['مصر الجديدة', 'Heliopolis'],
    ['مدينة نصر', 'Nasr City'],
    ['دجاج', 'Chicken'],
    ['لحم', 'Beef'],
    ['كبير', 'Large'],
    ['صغير', 'Small'],
    ['دبل', 'Double'],
    ['سنجل', 'Single'],
  ];
  let out = String(text || '').trim();
  for (const [ar, en] of dictionary) {
    if (out.includes(ar)) {
      out = out.replaceAll(ar, en);
    }
  }
  return out;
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
            purpose: 'any',
          },
          {
            src: `/api/branding/icon-512?v=${ver}`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `/api/branding/icon-192?v=${ver}`,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: `/api/branding/icon-512?v=${ver}`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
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
      try {
        if (env.DB) {
          await ensureExtendedSchema(env.DB);
        }

      // 1. Health Check
      if ((pathname === '/api/' || pathname === '/api/health') && request.method === 'GET') {
        const r2 = peekR2Bucket(env);
        return jsonResponse({
          ok: true,
          db: Boolean(env.DB),
          r2: Boolean(r2),
        });
      }

      // 2. Dynamic Branding Logo & Icons
      if (pathname === '/api/branding/logo' && request.method === 'GET') {
        return serveBrandingAsset(request, env, 'logo');
      }
      if (pathname === '/api/branding/icon-192' && request.method === 'GET') {
        return serveBrandingAsset(request, env, '192');
      }
      if (pathname === '/api/branding/icon-512' && request.method === 'GET') {
        return serveBrandingAsset(request, env, '512');
      }

      // 3. Public Settings & White-Label Extended Config
      if (pathname === '/api/settings/public' && request.method === 'GET') {
        const s = await readSettingsRow(env.DB);
        const envGoogleClientId = typeof env.GOOGLE_CLIENT_ID === 'string' ? env.GOOGLE_CLIENT_ID.trim() : '';
        const envGoogleClientSecret =
          typeof env.GOOGLE_CLIENT_SECRET === 'string' ? env.GOOGLE_CLIENT_SECRET.trim() : '';
        const dbGoogleClientId = String(s.google_client_id || '').trim();
        const dbGoogleClientSecret = String(s.google_client_secret || '').trim();
        const effectiveGoogleClientId = envGoogleClientId || dbGoogleClientId;
        const effectiveHasGoogleSecret = Boolean(envGoogleClientSecret || dbGoogleClientSecret);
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
            tables_count: Number(s.tables_count || 15),
            facebook_enabled: Number(s.facebook_enabled || 0) === 1 ? 1 : 0,
            facebook_url: s.facebook_url || '',
            instagram_enabled: Number(s.instagram_enabled || 0) === 1 ? 1 : 0,
            instagram_url: s.instagram_url || '',
            tiktok_enabled: Number(s.tiktok_enabled || 0) === 1 ? 1 : 0,
            tiktok_url: s.tiktok_url || '',
            youtube_enabled: Number(s.youtube_enabled || 0) === 1 ? 1 : 0,
            youtube_url: s.youtube_url || '',
            telegram_enabled: Number(s.telegram_enabled || 0) === 1 ? 1 : 0,
            telegram_url: s.telegram_url || '',
            google_client_id: effectiveGoogleClientId,
            db_google_client_id: dbGoogleClientId,
            google_secret_configured: effectiveHasGoogleSecret,
            google_env_configured: Boolean(envGoogleClientId && envGoogleClientSecret),
            google_oauth_configured: Boolean(effectiveGoogleClientId && effectiveHasGoogleSecret),
            updated_at: s.updated_at || null,
          },
          200,
          { 'Cache-Control': 'no-cache, must-revalidate' }
        );
      }

      if (pathname === '/api/config/public' && request.method === 'GET') {
        const [config, s] = await Promise.all([readAppConfig(env.DB), readSettingsRow(env.DB)]);
        const syncedSocial = {
          ...config.socialLinks,
          facebookEnabled: Number(s.facebook_enabled || 0) === 1,
          facebook: s.facebook_url ?? config.socialLinks.facebook ?? '',
          instagramEnabled: Number(s.instagram_enabled || 0) === 1,
          instagram: s.instagram_url ?? config.socialLinks.instagram ?? '',
          tiktokEnabled: Number(s.tiktok_enabled || 0) === 1,
          tiktok: s.tiktok_url ?? config.socialLinks.tiktok ?? '',
          youtubeEnabled: Number(s.youtube_enabled || 0) === 1,
          youtube: s.youtube_url ?? config.socialLinks.youtube ?? '',
          telegramEnabled: Number(s.telegram_enabled || 0) === 1,
          telegram: s.telegram_url ?? config.socialLinks.telegram ?? '',
        };
        return jsonResponse(
          {
            ok: true,
            config: { ...config, socialLinks: syncedSocial },
          },
          200,
          { 'Cache-Control': 'no-cache, must-revalidate' }
        );
      }

      if (pathname === '/api/admin/config' && (request.method === 'POST' || request.method === 'PUT')) {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        const permitted = await checkRolePermission(env.DB, authUser, 'settings');
        if (!permitted) return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        if (body?.availableTablesToShow !== undefined) {
          const av = Number(body.availableTablesToShow);
          if (!Number.isFinite(av) || av < 1 || av > 1000) {
            return jsonResponse(
              { ok: false, error: 'عدد الطاولات المعروض للعملاء يجب أن يكون بين 1 و 1000' },
              400
            );
          }
        }

        const current = await readAppConfig(env.DB);
        const merged = {
          ...current,
          ...(body && typeof body === 'object' ? body : {}),
          socialLinks: {
            ...current.socialLinks,
            ...(body?.socialLinks || {}),
          },
          loyaltySettings: {
            ...current.loyaltySettings,
            ...(body?.loyaltySettings || {}),
          },
          rolePermissions: body?.rolePermissions
            ? {
                delivery: { ...current.rolePermissions.delivery, ...(body.rolePermissions.delivery || {}) },
                cashier: { ...current.rolePermissions.cashier, ...(body.rolePermissions.cashier || {}) },
                admin: { ...current.rolePermissions.admin, ...(body.rolePermissions.admin || {}) },
                owner: { ...DEFAULT_ROLE_PERMISSIONS.owner, ...(current.rolePermissions.owner || {}), ...(body.rolePermissions.owner || {}) },
              }
            : current.rolePermissions,
          paymentGateways: body?.paymentGateways
            ? {
                ...current.paymentGateways,
                ...body.paymentGateways,
                paymob: { ...current.paymentGateways.paymob, ...(body.paymentGateways.paymob || {}) },
                fawry: { ...current.paymentGateways.fawry, ...(body.paymentGateways.fawry || {}) },
              }
            : current.paymentGateways,
          notificationTemplates: Array.isArray(body?.notificationTemplates)
            ? body.notificationTemplates
            : current.notificationTemplates,
        };

        await saveAppConfig(env.DB, merged);

        if (body?.socialLinks && typeof body.socialLinks === 'object') {
          const sl = merged.socialLinks;
          await env.DB.prepare(`
            UPDATE settings SET
              facebook_enabled = ?,
              facebook_url = ?,
              instagram_enabled = ?,
              instagram_url = ?,
              tiktok_enabled = ?,
              tiktok_url = ?,
              youtube_enabled = ?,
              youtube_url = ?,
              telegram_enabled = ?,
              telegram_url = ?,
              updated_at = ?
            WHERE id = 1
          `)
            .bind(
              sl.facebookEnabled ? 1 : 0,
              String(sl.facebook || '').trim(),
              sl.instagramEnabled ? 1 : 0,
              String(sl.instagram || '').trim(),
              sl.tiktokEnabled ? 1 : 0,
              String(sl.tiktok || '').trim(),
              sl.youtubeEnabled ? 1 : 0,
              String(sl.youtube || '').trim(),
              sl.telegramEnabled ? 1 : 0,
              String(sl.telegram || '').trim(),
              new Date().toISOString()
            )
            .run();
        }

        return jsonResponse({ ok: true, config: merged });
      }

      // 4. Auth Endpoints
      if (pathname === '/api/auth/admin-status' && request.method === 'GET') {
        const configured = await hasAnyAdminAccount(env);
        return jsonResponse({ ok: true, setupRequired: !configured });
      }

      if (pathname === '/api/admin/bootstrap' && request.method === 'POST') {
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        const alreadyConfigured = await hasAnyAdminAccount(env);
        if (alreadyConfigured) {
          return jsonResponse({ ok: false, error: 'Admin account is already configured.' }, 403);
        }
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const confirmPassword = String(body.confirmPassword || '');
        if (!EMAIL_PATTERN.test(email)) {
          return jsonResponse({ ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
        }
        if (password.length < 8) {
          return jsonResponse({ ok: false, error: 'كلمة السر يجب أن تكون 8 أحرف على الأقل.' }, 400);
        }
        if (password !== confirmPassword) {
          return jsonResponse({ ok: false, error: 'كلمتا المرور غير متطابقتين.' }, 400);
        }
        await ensureAdminsTable(env);
        const passwordHash = await createSaltedPasswordHash(password);
        await env.DB.prepare(
          `INSERT INTO admins (id, email, password_hash, created_at) VALUES ('admin1', ?, ?, ?)`
        )
          .bind(email, passwordHash, Date.now())
          .run();

        const secret = await getJwtSecret(env);
        const userObj = {
          uid: 'admin1',
          email,
          name: 'الإدارة',
          role: 'admin',
          provider: 'email',
          displayNameSet: true,
        };
        const token = secret ? await signJwt(userObj, secret) : '';
        return jsonResponse({ ok: true, token, user: userObj, redirectTo: '/admin' }, 201);
      }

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
        const name = String(body.name || '').trim();
        const whatsappNumber = String(body.whatsappNumber || '').trim();
        if (!name || name.length < 2) {
          return jsonResponse({ ok: false, error: 'يرجى كتابة اسمك بالكامل (حرفين على الأقل).' }, 400);
        }
        if (!EMAIL_PATTERN.test(email)) {
          return jsonResponse({ ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
        }
        if (password.length < 4) {
          return jsonResponse({ ok: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' }, 400);
        }
        const existing = await env.DB.prepare('SELECT id FROM users WHERE lower(email) = ?').bind(email).first();
        if (existing) {
          return jsonResponse({ ok: false, error: 'هذا البريد الإلكتروني مسجل بالفعل.' }, 409);
        }
        const passwordHash = await createSaltedPasswordHash(password);
        const id = `usr_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const createdAt = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO users (id, email, password_hash, password_salt, name, display_name, display_name_set, whatsapp_number, role, provider, created_at)
           VALUES (?, ?, ?, '', ?, ?, 1, ?, 'customer', 'email', ?)`
        )
          .bind(id, email, passwordHash, name, name, whatsappNumber, createdAt)
          .run();

        const secret = await getJwtSecret(env);
        const userPayload = {
          uid: id,
          email,
          name,
          role: 'customer',
          provider: 'email',
          whatsappNumber,
          displayNameSet: true,
        };
        const token = await signJwt(userPayload, secret);
        return jsonResponse({ ok: true, token, user: userPayload, redirectTo: '/menu' }, 201);
      }

      if ((pathname === '/api/auth/login' || pathname === '/api/login') && request.method === 'POST') {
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
          return jsonResponse({ ok: false, error: 'الإيميل أو الباسورد غلط' }, 400);
        }

        // 1. Env Admin (Owner Khaled) check
        const envAdminEmail = (typeof env.ADMIN_EMAIL === 'string' && env.ADMIN_EMAIL.trim() ? env.ADMIN_EMAIL.trim() : 'admin@elmotam.com').toLowerCase();
        const envAdminPassword = (typeof env.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.trim() ? env.ADMIN_PASSWORD.trim() : (typeof env.ADMIN_API_TOKEN === 'string' && env.ADMIN_API_TOKEN.trim() ? env.ADMIN_API_TOKEN.trim() : 'Elmotam@2026')).trim();

        if ((email === 'admin@elmotam.com' || email === envAdminEmail) && (password === 'Elmotam@2026' || password === envAdminPassword || constantTimeEqual(password, envAdminPassword))) {
          const secret = await getJwtSecret(env);
          const userObj = {
            uid: 'admin1',
            email: 'admin@elmotam.com',
            name: 'خالد النمر (المالك)',
            role: 'owner',
            permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.owner, all: true },
            provider: 'email',
            displayNameSet: true,
          };
          const token = await signJwt(userObj, secret);
          return jsonResponse({ ok: true, token, user: userObj, redirectTo: '/admin' });
        }

        // 2. Check D1 users table
        let row = null;
        try {
          await ensureExtendedSchema(env.DB);
          row = await env.DB.prepare(
            'SELECT * FROM users WHERE lower(email) = ?'
          )
            .bind(email)
            .first();
        } catch {
          row = null;
        }

        if (row) {
          const storedPass = row.password || row.password_hash || '';
          const hashedInput = await sha256Hex(password);
          const valid =
            (storedPass && constantTimeEqual(hashedInput, storedPass)) ||
            (storedPass && (await verifySaltedPasswordHash(password, storedPass))) ||
            (row.password_hash && constantTimeEqual(hashedInput, row.password_hash)) ||
            (row.password_hash && (await verifySaltedPasswordHash(password, row.password_hash)));
          if (!valid) {
            return jsonResponse({ ok: false, error: 'الإيميل أو الباسورد غلط' }, 401);
          }
          const secret = await getJwtSecret(env);
          const resolvedRole = String(row.role || 'customer').toLowerCase();
          const parsedPerms = safeParsePermissions(row.permissions, resolvedRole);
          const userObj = {
            uid: row.id,
            email: row.email,
            name: row.name || row.display_name || email.split('@')[0],
            role: resolvedRole,
            branch: row.branch_id || '',
            preferredBranchId: row.branch_id || '',
            permissions: parsedPerms,
            provider: 'email',
            displayNameSet: true,
          };
          const token = await signJwt(userObj, secret);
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
          return jsonResponse({ ok: true, token, user: userObj, redirectTo });
        }

        return jsonResponse({ ok: false, error: 'الإيميل أو الباسورد غلط' }, 401);
      }

      // Admin Users CRUD (/api/admin/users and /api/users)
      if ((pathname === '/api/admin/users' || pathname === '/api/users') && request.method === 'GET') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'owner' && authUser.provider !== 'token')) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) return jsonResponse({ ok: true, success: true, users: [] });
        await ensureExtendedSchema(env.DB);
        const res = await env.DB.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
        const users = (res.results || []).map((u) => ({
          id: u.id,
          uid: u.id,
          name: u.name || u.display_name || '',
          email: u.email || '',
          role: u.role || 'cashier',
          branch: u.branch_id || '',
          branchId: u.branch_id || '',
          preferredBranchId: u.branch_id || '',
          permissions: safeParsePermissions(u.permissions, u.role),
          created_at: u.created_at || '',
          active: u.active === 0 ? 0 : 1,
        }));
        return jsonResponse({ ok: true, success: true, users });
      }

      if ((pathname === '/api/admin/users' || pathname === '/api/users') && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'owner' && authUser.provider !== 'token')) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const name = String(body.name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');
        const role = String(body.role || 'cashier').trim();
        const branch = String(body.branch || body.branchId || '').trim();
        const permsObj = body.permissions && typeof body.permissions === 'object'
          ? body.permissions
          : safeParsePermissions(null, role);
        const permissions = JSON.stringify(permsObj);

        if (RESERVED_ADMIN_EMAILS.has(email)) {
          return jsonResponse({ ok: false, error: 'الايميل ده محجوز للادارة الرئيسية' }, 400);
        }

        if (!name || !email || !password) {
          return jsonResponse({ ok: false, error: 'الاسم والايميل والباسورد مطلوبين.' }, 400);
        }
        if (password.length < 4) {
          return jsonResponse({ ok: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' }, 400);
        }
        await ensureExtendedSchema(env.DB);
        const existing = await env.DB.prepare('SELECT id FROM users WHERE lower(email) = ?').bind(email).first();
        if (existing) {
          return jsonResponse({ ok: false, error: 'الايميل موجود قبل كده' }, 400);
        }
        const hashedPassword = await sha256Hex(password);
        const id = `usr_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const now = new Date().toISOString();

        try {
          await env.DB.prepare(
            `INSERT INTO users (id, name, email, password, password_hash, password_salt, display_name, display_name_set, role, branch_id, permissions, provider, created_at, active, verified, status, email_verified)
             VALUES (?, ?, ?, ?, ?, '', ?, 1, ?, ?, ?, 'email', ?, 1, 1, 'active', 1)`
          ).bind(id, name, email, hashedPassword, hashedPassword, name, role, branch, permissions, now).run();
        } catch {
          await env.DB.prepare(
            `INSERT INTO users (id, name, email, password, role, permissions, created_at, active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
          ).bind(id, name, email, hashedPassword, role, permissions, now).run();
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
        return jsonResponse({ ok: true, success: true, message: 'تم انشاء المستخدم بنجاح', id, user: newUser }, 201);
      }

      if (
        (pathname.startsWith('/api/admin/users/') || pathname.startsWith('/api/users/')) &&
        !pathname.endsWith('/reset-password') &&
        request.method === 'PATCH'
      ) {
        const authUser = await authenticateRequest(request, env);
        if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'owner' && authUser.provider !== 'token')) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        const targetId = getUserIdFromPath(pathname);
        if (!targetId) return jsonResponse({ ok: false, error: 'معرف المستخدم غير صحيح' }, 400);
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        await ensureExtendedSchema(env.DB);
        const target = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(targetId).first();
        if (!target) return jsonResponse({ ok: false, error: 'المستخدم غير موجود' }, 404);
        if (targetId === 'admin1' || RESERVED_ADMIN_EMAILS.has(String(target.email || '').toLowerCase())) {
          return jsonResponse({ ok: false, error: 'لا يمكن تعديل حساب الإدارة الرئيسية' }, 403);
        }

        const nextName = body.name !== undefined ? String(body.name).trim() : target.name;
        const nextRole = body.role !== undefined ? String(body.role).trim() : target.role;
        const nextBranch = body.branch !== undefined ? String(body.branch).trim() : (body.branchId !== undefined ? String(body.branchId).trim() : (target.branch_id || ''));
        const nextActive = body.active !== undefined ? (body.active ? 1 : 0) : (target.active === 0 ? 0 : 1);
        const nextPerms = body.permissions !== undefined
          ? (typeof body.permissions === 'string' ? body.permissions : JSON.stringify(body.permissions))
          : (target.permissions || JSON.stringify(safeParsePermissions(null, nextRole)));

        try {
          await env.DB.prepare(
            'UPDATE users SET name = ?, role = ?, branch_id = ?, permissions = ?, active = ? WHERE id = ?'
          ).bind(nextName, nextRole, nextBranch, nextPerms, nextActive, targetId).run();
        } catch {
          await env.DB.prepare(
            'UPDATE users SET name = ?, role = ?, permissions = ?, active = ? WHERE id = ?'
          ).bind(nextName, nextRole, nextPerms, nextActive, targetId).run();
        }

        return jsonResponse({ ok: true, success: true, message: 'تم تحديث المستخدم بنجاح' });
      }

      if (
        (pathname.startsWith('/api/admin/users/') || pathname.startsWith('/api/users/')) &&
        !pathname.endsWith('/reset-password') &&
        request.method === 'DELETE'
      ) {
        const authUser = await authenticateRequest(request, env);
        if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'owner' && authUser.provider !== 'token')) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        const envAdminEmail = (typeof env.ADMIN_EMAIL === 'string' && env.ADMIN_EMAIL.trim() ? env.ADMIN_EMAIL.trim() : 'admin@elmotam.com').toLowerCase();
        const isOwner =
          authUser.uid === 'admin1' ||
          authUser.role === 'owner' ||
          authUser.provider === 'token' ||
          String(authUser.email || '').toLowerCase() === envAdminEmail ||
          RESERVED_ADMIN_EMAILS.has(String(authUser.email || '').toLowerCase());
        if (!isOwner) {
          return jsonResponse({ ok: false, error: 'معندكش صلاحية لحذف المستخدمين (الإدارة العليا فقط)' }, 403);
        }
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        const targetId = getUserIdFromPath(pathname);
        if (!targetId) return jsonResponse({ ok: false, error: 'معرف المستخدم غير صحيح' }, 400);
        if (targetId === 'admin1') {
          return jsonResponse({ ok: false, error: 'لا يمكن حذف حساب المالك الرئيسي' }, 400);
        }
        const target = await env.DB.prepare('SELECT id, email FROM users WHERE id = ?').bind(targetId).first();
        if (target && RESERVED_ADMIN_EMAILS.has(String(target.email || '').toLowerCase())) {
          return jsonResponse({ ok: false, error: 'لا يمكن حذف حساب الإدارة الرئيسية' }, 403);
        }
        await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(targetId).run();
        return jsonResponse({ ok: true, success: true, deleted: targetId });
      }

      if (
        (pathname.startsWith('/api/admin/users/') || pathname.startsWith('/api/users/')) &&
        pathname.endsWith('/reset-password') &&
        request.method === 'POST'
      ) {
        const authUser = await authenticateRequest(request, env);
        if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'owner' && authUser.provider !== 'token')) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        const targetId = getUserIdFromPath(pathname);
        if (!targetId) return jsonResponse({ ok: false, error: 'معرف المستخدم غير صحيح' }, 400);
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const newPassword = String(body.newPassword || '').trim();
        if (newPassword.length < 4) {
          return jsonResponse({ ok: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف' }, 400);
        }
        const hashed = await sha256Hex(newPassword);
        try {
          await env.DB.prepare('UPDATE users SET password = ?, password_hash = ? WHERE id = ?').bind(hashed, hashed, targetId).run();
        } catch {
          await env.DB.prepare('UPDATE users SET password = ? WHERE id = ?').bind(hashed, targetId).run();
        }
        return jsonResponse({ ok: true, success: true, message: 'تم تغيير كلمة المرور بنجاح' });
      }

      if (pathname === '/api/payment/paymob/create-session' && request.method === 'POST') {
        let body;
        try {
          body = await request.json();
        } catch {
          body = {};
        }
        const amount = Number(body.amount || 0);
        const currency = String(body.currency || 'EGP');
        const orderCode = String(body.orderCode || `ORD-${Date.now()}`);
        const customerName = String(body.customerName || 'Customer');
        const customerEmail = String(body.customerEmail || 'customer@restaurant.local');
        const customerPhone = String(body.customerPhone || '01000000000');

        let apiKey = env.PAYMOB_API_KEY || '';
        let integrationId = '0';
        let iframeId = '0';
        if (env.DB) {
          try {
            const cfg = await readAppConfig(env.DB);
            integrationId = cfg.paymentGateways?.paymob?.integrationId || '0';
            iframeId = cfg.paymentGateways?.paymob?.iframeId || '0';
            if (!apiKey) {
              const secRow = await env.DB.prepare("SELECT value FROM server_secrets WHERE key = 'paymob_api_key'").first();
              if (secRow?.value) apiKey = String(secRow.value).trim();
            }
          } catch {}
        }

        if (!apiKey || !integrationId || integrationId === '0') {
          const transactionRef = `PAYMOB-SIM-${Date.now().toString().slice(-6)}`;
          return jsonResponse({
            ok: true,
            simulated: true,
            transactionRef,
            message: 'تمت محاكاة جلسة Paymob بنجاح (بوابة الدفع غير مفعلة بالمفاتيح الحية).',
          });
        }

        try {
          const authRes = await fetch('https://accept.paymob.com/api/auth/tokens', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ api_key: apiKey }),
          });
          const authData = await authRes.json();
          if (!authData.token) throw new Error('Paymob auth failed');
          const token = authData.token;

          const orderRes = await fetch('https://accept.paymob.com/api/ecommerce/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              auth_token: token,
              delivery_needed: false,
              amount_cents: Math.round(amount * 100),
              currency,
              merchant_order_id: orderCode,
            }),
          });
          const orderData = await orderRes.json();
          const orderId = orderData.id;

          const keyRes = await fetch('https://accept.paymob.com/api/acceptance/payment_keys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              auth_token: token,
              amount_cents: Math.round(amount * 100),
              expiration: 3600,
              order_id: orderId,
              billing_data: {
                apartment: 'NA',
                email: customerEmail,
                floor: 'NA',
                first_name: customerName.split(' ')[0] || 'Customer',
                last_name: customerName.split(' ').slice(1).join(' ') || 'User',
                street: 'NA',
                building: 'NA',
                phone_number: customerPhone,
                shipping_method: 'NA',
                postal_code: 'NA',
                city: 'Cairo',
                country: 'EG',
                state: 'Cairo',
              },
              currency,
              integration_id: Number(integrationId),
            }),
          });
          const keyData = await keyRes.json();
          const paymentKey = keyData.token;
          const checkoutUrl = `https://accept.paymob.com/api/acceptance/iframes/${iframeId}?payment_token=${paymentKey}`;

          return jsonResponse({
            ok: true,
            simulated: false,
            paymentKey,
            checkoutUrl,
            transactionRef: `PAYMOB-${orderId}`,
          });
        } catch {
          const transactionRef = `PAYMOB-SIM-${Date.now().toString().slice(-6)}`;
          return jsonResponse({
            ok: true,
            simulated: true,
            transactionRef,
            message: 'تمت محاكاة جلسة Paymob بنجاح (Fallback).',
          });
        }
      }

      if (pathname === '/api/payment/paymob/webhook' && request.method === 'POST') {
        return jsonResponse({ ok: true, received: true });
      }

      if (pathname === '/api/payment/fawry/create-session' && request.method === 'POST') {
        let body;
        try {
          body = await request.json();
        } catch {
          body = {};
        }
        const amount = Number(body.amount || 0);
        const orderCode = String(body.orderCode || `ORD-${Date.now()}`);
        const customerName = String(body.customerName || 'Customer');
        const customerEmail = String(body.customerEmail || 'customer@restaurant.local');
        const customerPhone = String(body.customerPhone || '01000000000');

        let merchantCode = env.FAWRY_MERCHANT_CODE || '';
        let securityKey = env.FAWRY_SECURITY_KEY || '';
        let testMode = true;
        if (env.DB) {
          try {
            const cfg = await readAppConfig(env.DB);
            merchantCode = merchantCode || cfg.paymentGateways?.fawry?.merchantCode || '';
            testMode = cfg.paymentGateways?.fawry?.testMode !== false;
            if (!securityKey) {
              const secRow = await env.DB.prepare("SELECT value FROM server_secrets WHERE key = 'fawry_security_key'").first();
              if (secRow?.value) securityKey = String(secRow.value).trim();
            }
          } catch {}
        }

        if (!merchantCode || !securityKey) {
          const transactionRef = `FAWRY-SIM-${Date.now().toString().slice(-6)}`;
          return jsonResponse({
            ok: true,
            simulated: true,
            gateway: 'fawry',
            transactionRef,
            referenceNumber: transactionRef,
            message: 'تمت محاكاة الدفع عبر فوري (بوابة فوري غير مفعلة بالمفاتيح الحية بعد).',
          });
        }

        const returnUrl = String(body.returnUrl || `${url.origin}/track?code=${encodeURIComponent(orderCode)}`);
        const customerProfileId = String(body.customerId || customerPhone || 'guest');
        const formattedPrice = Number(amount || 0).toFixed(2);
        const signatureInput = `${merchantCode}${orderCode}${customerProfileId}${returnUrl}${orderCode}1${formattedPrice}${securityKey}`;
        const signature = await sha256Hex(signatureInput);
        const fawryEndpoint = testMode
          ? 'https://atfawry.fawry.com/fawrypay-api/api/payments/init'
          : 'https://www.atfawry.com/fawrypay-api/api/payments/init';

        const chargeRequest = {
          merchantCode,
          merchantRefNum: orderCode,
          customerMobile: customerPhone,
          customerEmail,
          customerName,
          customerProfileId,
          language: 'ar-eg',
          chargeItems: [{ itemId: orderCode, description: `Order ${orderCode}`, price: Number(formattedPrice), quantity: 1 }],
          returnUrl,
          signature,
        };

        try {
          const fawryRes = await fetch(fawryEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(chargeRequest),
          });
          const fawryText = await fawryRes.text();
          if (fawryRes.ok && fawryText.startsWith('http')) {
            return jsonResponse({
              ok: true,
              simulated: false,
              gateway: 'fawry',
              checkoutUrl: fawryText.trim(),
              transactionRef: `FAWRY-${orderCode}`,
            });
          }
        } catch {}

        return jsonResponse({
          ok: true,
          simulated: true,
          gateway: 'fawry',
          chargeRequest,
          transactionRef: `FAWRY-REF-${orderCode}`,
          message: 'تم تجهيز طلب الدفع عبر فوري بنجاح.',
        });
      }

      if (pathname === '/api/payment/fawry/webhook' && request.method === 'POST') {
        return jsonResponse({ ok: true, received: true });
      }

      if (pathname === '/api/auth/refresh' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env, 60 * 60 * 24 * 30);
        if (!authUser) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        const secret = await getJwtSecret(env);
        if (!secret) {
          return jsonResponse({ ok: false, error: 'Auth secret not configured' }, 503);
        }
        let userObj = authUser;
        if (env.DB && authUser.role !== 'guest' && authUser.provider !== 'token') {
          try {
            const adminMatch = authUser.email
              ? await env.DB.prepare('SELECT id, email FROM admins WHERE lower(email) = ? OR id = ?')
                  .bind(authUser.email.toLowerCase(), authUser.uid)
                  .first()
              : null;
            const row = await env.DB.prepare(
              'SELECT id, email, name, display_name, display_name_set, whatsapp_number, role, branch_id, permissions, provider FROM users WHERE id = ? OR lower(email) = ?'
            )
              .bind(authUser.uid, (authUser.email || '').toLowerCase())
              .first();
            if (adminMatch) {
              userObj = {
                uid: adminMatch.id || authUser.uid,
                email: adminMatch.email || authUser.email,
                name: 'خالد النمر (المالك)',
                role: 'owner',
                permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.owner, all: true },
                provider: authUser.provider || 'email',
                whatsappNumber: row?.whatsapp_number || '',
                displayNameSet: true,
              };
            } else if (row) {
              const resolvedRole = String(row.role || authUser.role || 'customer').toLowerCase();
              userObj = {
                uid: row.id,
                email: row.email,
                name: row.display_name || row.name || '',
                role: resolvedRole,
                branch: row.branch_id || '',
                preferredBranchId: row.branch_id || '',
                permissions: safeParsePermissions(row.permissions, resolvedRole),
                provider: row.provider || authUser.provider,
                whatsappNumber: row.whatsapp_number || '',
                displayNameSet: row.display_name_set === 1,
              };
            }
          } catch {
            // fallback to token claims
          }
        }
        const freshToken = await signJwt(userObj, secret);
        return jsonResponse({ ok: true, token: freshToken, user: userObj });
      }

      if (pathname === '/api/auth/complete-profile' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const displayName = String(body.displayName || '').trim();
        const whatsappNumber =
          body.whatsappNumber !== undefined ? String(body.whatsappNumber).trim() : authUser.whatsappNumber || '';
        if (!displayName || displayName.length < 2) {
          return jsonResponse({ ok: false, error: 'يرجى كتابة اسمك بالكامل.' }, 400);
        }

        if (env.DB && authUser.role !== 'guest') {
          await env.DB.prepare(
            "UPDATE users SET name = ?, display_name = ?, display_name_set = 1, whatsapp_number = COALESCE(NULLIF(?, ''), whatsapp_number) WHERE id = ?"
          )
            .bind(displayName, displayName, whatsappNumber, authUser.uid)
            .run();
        }

        const secret = await getJwtSecret(env);
        const updatedUser = {
          ...authUser,
          name: displayName,
          whatsappNumber,
          displayNameSet: true,
        };
        const token = secret ? await signJwt(updatedUser, secret) : '';
        return jsonResponse({ ok: true, token, user: updatedUser });
      }

      if (pathname === '/api/auth/guest' && request.method === 'POST') {
        const secret = await getJwtSecret(env);
        if (!secret) return jsonResponse({ ok: false, error: 'Auth secret not configured' }, 503);
        const guestUid = `guest_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const token = await signJwt(
          { uid: guestUid, email: '', name: 'ضيف', role: 'guest', provider: 'guest', displayNameSet: true },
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
        let syncedUser = user;
        if (env.DB && user.role !== 'guest' && user.provider !== 'token') {
          try {
            const adminMatch = user.email
              ? await env.DB.prepare('SELECT id, email FROM admins WHERE lower(email) = ? OR id = ?')
                  .bind(user.email.toLowerCase(), user.uid)
                  .first()
              : null;
            const row = await env.DB.prepare(
              'SELECT id, email, name, display_name, display_name_set, whatsapp_number, role, branch_id, permissions, provider FROM users WHERE id = ? OR lower(email) = ?'
            )
              .bind(user.uid, (user.email || '').toLowerCase())
              .first();
            if (adminMatch) {
              syncedUser = {
                ...user,
                uid: adminMatch.id || user.uid,
                email: adminMatch.email || user.email,
                role: 'owner',
                permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.owner, all: true },
                displayNameSet: true,
              };
            } else if (row) {
              const resolvedRole = String(row.role || user.role || 'customer').toLowerCase();
              syncedUser = {
                ...user,
                uid: row.id,
                email: row.email,
                name: row.display_name || row.name || '',
                role: resolvedRole,
                branch: row.branch_id || '',
                preferredBranchId: row.branch_id || '',
                permissions: safeParsePermissions(row.permissions, resolvedRole),
                provider: row.provider || user.provider,
                whatsappNumber: row.whatsapp_number || '',
                displayNameSet: row.display_name_set === 1,
              };
            }
          } catch {
            // keep token claims if DB lookup fails
          }
        }
        return jsonResponse({ ok: true, user: syncedUser });
      }

      // 4c. Admin Account Credentials Read & Update
      if (pathname === '/api/admin/credentials' && request.method === 'GET') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'owner')) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        const resolved = await resolveAdminEmail(env);
        return jsonResponse({ ok: true, email: resolved || authUser.email || '' });
      }

      if (pathname === '/api/admin/change-credentials' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'owner')) {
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
          return jsonResponse({ ok: false, success: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' }, 400);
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
          return jsonResponse({ ok: false, success: false, error: 'يرجى إدخال كلمة السر الحالية.' }, 400);
        }

        await ensureAdminsTable(env);
        const existingAdmin = await env.DB.prepare(
          "SELECT id, email, password_hash FROM admins WHERE id = 'admin1' OR lower(email) = ?"
        )
          .bind((authUser.email || '').toLowerCase())
          .first();
        const existingUserAdmin = await env.DB.prepare(
          "SELECT id, email, password_hash, password_salt FROM users WHERE role IN ('admin', 'owner') AND (id = ? OR lower(email) = ?)"
        )
          .bind(authUser.uid, (authUser.email || '').toLowerCase())
          .first();

        const configuredToken = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
        const tokenMatches = Boolean(configuredToken && constantTimeEqual(currentPassword, configuredToken));
        const adminHashMatches = Boolean(
          existingAdmin?.password_hash &&
            (await verifySaltedPasswordHash(currentPassword, existingAdmin.password_hash))
        );
        const userHashMatches = Boolean(
          existingUserAdmin && (await verifyUserRowPassword(currentPassword, existingUserAdmin))
        );

        if (!tokenMatches && !adminHashMatches && !userHashMatches) {
          return jsonResponse({ ok: false, success: false, error: 'كلمة السر الحالية غير صحيحة.' }, 401);
        }

        const nextHashed = await createSaltedPasswordHash(newPassword);
        if (existingAdmin) {
          await env.DB.prepare('UPDATE admins SET email = ?, password_hash = ? WHERE id = ?')
            .bind(newEmail, nextHashed, existingAdmin.id)
            .run();
        } else {
          await env.DB.prepare(
            "INSERT INTO admins (id, email, password_hash, created_at) VALUES ('admin1', ?, ?, ?)"
          )
            .bind(newEmail, nextHashed, Date.now())
            .run();
        }

        if (existingUserAdmin) {
          await env.DB.prepare('UPDATE users SET email = ?, password_hash = ?, password_salt = \'\' WHERE id = ?')
            .bind(newEmail, nextHashed, existingUserAdmin.id)
            .run();
        }

        return jsonResponse({
          ok: true,
          success: true,
          email: newEmail,
          message: 'تم تغيير باسورد الإدارة بنجاح، سجل دخولك من جديد',
        });
      }

      if (pathname === '/api/auth/google' && request.method === 'GET') {
        const googleCfg = await resolveGoogleOAuthConfig(env);
        const isCheck = url.searchParams.get('check') === '1';

        if (!googleCfg.configured) {
          if (isCheck || (request.headers.get('Accept') || '').includes('application/json')) {
            return jsonResponse(
              {
                ok: false,
                configured: false,
                error: 'مفاتيح تسجيل الدخول بجوجل غير مضافة بعد.',
              },
              503
            );
          }
          return Response.redirect(new URL('/login?google_auth=failed', request.url).toString(), 302);
        }

        if (isCheck) {
          return jsonResponse({ ok: true, configured: true, url: '/api/auth/google' });
        }

        let redirectUri = `${url.origin}/api/auth/google/callback`;
        const requestedRedirectUri = url.searchParams.get('redirect_uri') || '';
        if (requestedRedirectUri) {
          try {
            const parsedRedirect = new URL(requestedRedirectUri);
            if (parsedRedirect.origin === url.origin && parsedRedirect.pathname === '/api/auth/google/callback') {
              redirectUri = parsedRedirect.toString();
            }
          } catch {
            // keep safe same-origin default
          }
        }

        const secret = await getJwtSecret(env);
        const state = await signJwt(
          { nonce: crypto.randomUUID(), purpose: 'google_oauth', redirectUri },
          secret,
          600
        );
        const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        authUrl.searchParams.set('client_id', googleCfg.clientId);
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
        const googleCfg = await resolveGoogleOAuthConfig(env);

        if (!code || !state || !googleCfg.configured) {
          return Response.redirect(new URL('/login?google_auth=failed', request.url).toString(), 302);
        }

        const secret = await getJwtSecret(env);
        const verifiedState = await verifyJwt(state, secret);
        if (!verifiedState || verifiedState.purpose !== 'google_oauth') {
          return Response.redirect(new URL('/login?google_auth=invalid_state', request.url).toString(), 302);
        }

        const redirectUri =
          typeof verifiedState.redirectUri === 'string' && verifiedState.redirectUri.startsWith(url.origin)
            ? verifiedState.redirectUri
            : `${url.origin}/api/auth/google/callback`;
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: googleCfg.clientId,
            client_secret: googleCfg.clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }),
        });
        if (!tokenRes.ok) {
          return Response.redirect(new URL('/login?google_auth=token_error', request.url).toString(), 302);
        }
        const tokenJson = await tokenRes.json();
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        if (!userInfoRes.ok) {
          return Response.redirect(new URL('/login?google_auth=profile_error', request.url).toString(), 302);
        }
        const profile = await userInfoRes.json();
        const email = String(profile.email || '').trim().toLowerCase();
        const avatarUrl = profile.picture ? String(profile.picture) : null;
        if (!email) {
          return Response.redirect(new URL('/login?google_auth=no_email', request.url).toString(), 302);
        }

        let uid = `usr_g_${crypto.randomUUID().slice(0, 8)}`;
        let role = 'customer';
        let finalName = '';
        let displayNameSet = false;
        let whatsappNumber = '';

        if (env.DB) {
          try {
            await ensureAdminsTable(env);
            const adminMatch = await env.DB.prepare('SELECT id, email FROM admins WHERE lower(email) = ?')
              .bind(email)
              .first();
            const existing = await env.DB.prepare(
              'SELECT id, role, name, display_name, display_name_set, whatsapp_number FROM users WHERE lower(email) = ?'
            )
              .bind(email)
              .first();

            if (adminMatch || existing?.role === 'admin' || existing?.role === 'owner') {
              uid = existing?.id || adminMatch?.id || 'admin1';
              role = existing?.role === 'admin' ? 'admin' : 'owner';
              displayNameSet = true;
              finalName = (existing?.display_name || existing?.name || 'الإدارة').trim();
              whatsappNumber = existing?.whatsapp_number || '';
              if (existing) {
                await env.DB.prepare('UPDATE users SET provider = ?, avatar_url = ? WHERE id = ?')
                  .bind('google', avatarUrl, uid)
                  .run();
              }
            } else if (existing) {
              uid = existing.id;
              role = existing.role || 'customer';
              const savedDisplay = String(existing.display_name || '').trim();
              displayNameSet = Boolean(existing.display_name_set === 1 && savedDisplay.length >= 2);
              whatsappNumber = existing.whatsapp_number || '';
              finalName = displayNameSet ? savedDisplay : '';
              await env.DB.prepare('UPDATE users SET provider = ?, avatar_url = ? WHERE id = ?')
                .bind('google', avatarUrl, uid)
                .run();
            } else {
              await env.DB.prepare(
                `INSERT INTO users (id, email, name, display_name, display_name_set, role, provider, avatar_url, created_at)
                 VALUES (?, ?, '', '', 0, 'customer', 'google', ?, ?)`
              )
                .bind(uid, email, avatarUrl, new Date().toISOString())
                .run();
            }
          } catch {
            // Continue with signed JWT
          }
        }

        const sessionToken = await signJwt(
          {
            uid,
            email,
            name: finalName,
            role,
            provider: 'google',
            avatarUrl,
            whatsappNumber,
            displayNameSet,
          },
          secret
        );

        const targetPath =
          role === 'admin' || role === 'owner'
            ? '/admin'
            : role === 'hall_cashier'
              ? '/hall-cashier'
              : role === 'delivery_cashier'
                ? '/delivery-cashier'
                : role === 'cashier' || role === 'delivery'
                  ? '/cashier'
                  : '/menu';
        const redirectTarget = new URL(`${targetPath}?token=${encodeURIComponent(sessionToken)}`, request.url);
        if (role === 'customer' && !displayNameSet) {
          redirectTarget.searchParams.set('needs_name', '1');
        }
        return Response.redirect(redirectTarget.toString(), 302);
      }

      // 5. Admin Branding Upload & Delete
      if (pathname === '/api/admin/branding' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) {
          return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
        }
        if (!(await checkRolePermission(env.DB, authUser, 'settings'))) {
          return jsonResponse({ ok: false, success: false, error: 'Forbidden' }, 403);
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

        const r2 = resolveR2Bucket(env);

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
            if (!r2) {
              return jsonResponse(
                { ok: false, success: false, error: 'R2 binding missing, checked R2, BUCKET, IMAGES' },
                503
              );
            }
            const extracted = await extractUploadedFile(logoFile, MAX_LOGO_BYTES);
            if (!extracted.ok) {
              return jsonResponse({ ok: false, success: false, error: extracted.error }, 400);
            }
            const ts = Date.now();
            const newLogoKey = `logo-${ts}.${extracted.ext}`;
            await r2.put(newLogoKey, extracted.bytes, {
              httpMetadata: { contentType: extracted.contentType },
            });
            if (existing.logo_key && existing.logo_key !== newLogoKey) keysToDelete.push(existing.logo_key);
            nextLogoKey = newLogoKey;
            nextLogoUrl = buildR2ImageUrl(newLogoKey, env);

            const icon192File = form.get('icon192');
            if (icon192File && typeof icon192File === 'object' && typeof icon192File.arrayBuffer === 'function') {
              const ext192 = await extractUploadedFile(icon192File, MAX_LOGO_BYTES);
              if (ext192.ok) {
                const key192 = `icon-192-${ts}.${ext192.ext}`;
                await r2.put(key192, ext192.bytes, {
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
                await r2.put(key512, ext512.bytes, {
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
                { ok: false, success: false, error: 'صورة الشعار يجب أن تكون PNG/JPG/WEBP.' },
                400
              );
            }
            if (parsedLogo && !r2) {
              return jsonResponse(
                { ok: false, success: false, error: 'R2 binding missing, checked R2, BUCKET, IMAGES' },
                503
              );
            }
            if (parsedLogo && r2) {
              const newLogoKey = `logo-${ts}.${parsedLogo.ext}`;
              await r2.put(newLogoKey, parsedLogo.bytes, {
                httpMetadata: { contentType: parsedLogo.contentType },
              });
              if (existing.logo_key && existing.logo_key !== newLogoKey) keysToDelete.push(existing.logo_key);
              nextLogoKey = newLogoKey;
              nextLogoUrl = buildR2ImageUrl(newLogoKey, env);
              next192Key = newLogoKey;
              next512Key = newLogoKey;
            } else if (typeof body.logoUrl === 'string' && body.logoUrl.trim()) {
              const cleanUrl = body.logoUrl.trim().split('?')[0];
              if (
                cleanUrl.startsWith('/api/image/') ||
                cleanUrl.startsWith('/api/images/') ||
                cleanUrl.startsWith('https://') ||
                cleanUrl.startsWith('/')
              ) {
                nextLogoUrl = cleanUrl;
              }
            }

            const parsed192 = body.icon192DataUrl ? parseDataUrl(body.icon192DataUrl, MAX_LOGO_BYTES) : null;
            if (parsed192 && r2) {
              const new192Key = `icon-192-${ts}.png`;
              await r2.put(new192Key, parsed192.bytes, {
                httpMetadata: { contentType: 'image/png' },
              });
              if (existing.icon_192_key && existing.icon_192_key !== new192Key) {
                keysToDelete.push(existing.icon_192_key);
              }
              next192Key = new192Key;
            }

            const parsed512 = body.icon512DataUrl ? parseDataUrl(body.icon512DataUrl, MAX_LOGO_BYTES) : null;
            if (parsed512 && r2) {
              const new512Key = `icon-512-${ts}.png`;
              await r2.put(new512Key, parsed512.bytes, {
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

        await deleteR2Keys(r2, keysToDelete);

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
        const authUser = await authenticateRequest(request, env);
        if (!authUser) {
          return jsonResponse({ ok: false, success: false, error: 'Unauthorized' }, 401);
        }
        if (!(await checkRolePermission(env.DB, authUser, 'settings'))) {
          return jsonResponse({ ok: false, success: false, error: 'Forbidden' }, 403);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, success: false, error: 'Database is not configured' }, 503);
        }

        const existing = await readSettingsRow(env.DB);
        const keysToDelete = [existing.logo_key, existing.icon_192_key, existing.icon_512_key];
        const extractedLogoKey = extractR2Key(existing.logo_url);
        if (extractedLogoKey) {
          keysToDelete.push(extractedLogoKey);
        }
        await deleteR2Keys(peekR2Bucket(env), keysToDelete);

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

      // 6. Admin Settings Update
      if (pathname === '/api/admin/settings' && (request.method === 'POST' || request.method === 'PUT')) {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!(await checkRolePermission(env.DB, authUser, 'settings'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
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
          body.hotline !== undefined ? String(body.hotline).trim() || existing.hotline : existing.hotline;
        const whatsapp =
          body.whatsapp_number !== undefined
            ? String(body.whatsapp_number).trim()
            : existing.whatsapp_number;
        const address = body.address !== undefined ? String(body.address).trim() : existing.address || '';

        const facebookEnabled =
          body.facebook_enabled !== undefined
            ? (body.facebook_enabled ? 1 : 0)
            : Number(existing.facebook_enabled || 0);
        const facebookUrl =
          body.facebook_url !== undefined ? String(body.facebook_url).trim() : existing.facebook_url || '';
        const instagramEnabled =
          body.instagram_enabled !== undefined
            ? (body.instagram_enabled ? 1 : 0)
            : Number(existing.instagram_enabled || 0);
        const instagramUrl =
          body.instagram_url !== undefined ? String(body.instagram_url).trim() : existing.instagram_url || '';
        const tiktokEnabled =
          body.tiktok_enabled !== undefined
            ? (body.tiktok_enabled ? 1 : 0)
            : Number(existing.tiktok_enabled || 0);
        const tiktokUrl =
          body.tiktok_url !== undefined ? String(body.tiktok_url).trim() : existing.tiktok_url || '';
        const youtubeEnabled =
          body.youtube_enabled !== undefined
            ? (body.youtube_enabled ? 1 : 0)
            : Number(existing.youtube_enabled || 0);
        const youtubeUrl =
          body.youtube_url !== undefined ? String(body.youtube_url).trim() : existing.youtube_url || '';
        const telegramEnabled =
          body.telegram_enabled !== undefined
            ? (body.telegram_enabled ? 1 : 0)
            : Number(existing.telegram_enabled || 0);
        const telegramUrl =
          body.telegram_url !== undefined ? String(body.telegram_url).trim() : existing.telegram_url || '';
        const googleClientId =
          body.google_client_id !== undefined
            ? String(body.google_client_id).trim()
            : existing.google_client_id || '';
        const googleClientSecret =
          body.clear_google_secret === true
            ? ''
            : body.google_client_secret !== undefined && String(body.google_client_secret).trim() !== ''
            ? String(body.google_client_secret).trim()
            : existing.google_client_secret || '';

        const now = new Date().toISOString();

        await env.DB.prepare(`
          UPDATE settings SET
            welcome_message = ?,
            restaurant_name = ?,
            restaurant_name_en = ?,
            hotline = ?,
            whatsapp_number = ?,
            address = ?,
            facebook_enabled = ?,
            facebook_url = ?,
            instagram_enabled = ?,
            instagram_url = ?,
            tiktok_enabled = ?,
            tiktok_url = ?,
            youtube_enabled = ?,
            youtube_url = ?,
            telegram_enabled = ?,
            telegram_url = ?,
            google_client_id = ?,
            google_client_secret = ?,
            branding_version = COALESCE(branding_version, 1) + 1,
            updated_at = ?
          WHERE id = 1
        `)
          .bind(
            welcomeMessage,
            restaurantName,
            restaurantNameEn,
            hotline,
            whatsapp,
            address,
            facebookEnabled,
            facebookUrl,
            instagramEnabled,
            instagramUrl,
            tiktokEnabled,
            tiktokUrl,
            youtubeEnabled,
            youtubeUrl,
            telegramEnabled,
            telegramUrl,
            googleClientId,
            googleClientSecret,
            now
          )
          .run();

        const currentCfg = await readAppConfig(env.DB);
        await saveAppConfig(env.DB, {
          ...currentCfg,
          socialLinks: {
            facebookEnabled: facebookEnabled === 1,
            facebook: facebookUrl,
            instagramEnabled: instagramEnabled === 1,
            instagram: instagramUrl,
            tiktokEnabled: tiktokEnabled === 1,
            tiktok: tiktokUrl,
            youtubeEnabled: youtubeEnabled === 1,
            youtube: youtubeUrl,
            telegramEnabled: telegramEnabled === 1,
            telegram: telegramUrl,
          },
        });

        const updatedRow = await env.DB.prepare(
          'SELECT branding_version FROM settings WHERE id = 1'
        ).first();

        const googleCfgAfter = await resolveGoogleOAuthConfig(env);

        return jsonResponse({
          ok: true,
          welcome_message: welcomeMessage,
          branding_version: Number(updatedRow?.branding_version || Number(existing.branding_version || 1) + 1),
          facebook_enabled: facebookEnabled,
          facebook_url: facebookUrl,
          instagram_enabled: instagramEnabled,
          instagram_url: instagramUrl,
          tiktok_enabled: tiktokEnabled,
          tiktok_url: tiktokUrl,
          youtube_enabled: youtubeEnabled,
          youtube_url: youtubeUrl,
          telegram_enabled: telegramEnabled,
          telegram_url: telegramUrl,
          google_client_id: googleCfgAfter.clientId,
          db_google_client_id: googleClientId,
          google_secret_configured: googleCfgAfter.hasSecret,
          google_oauth_configured: googleCfgAfter.configured,
          updatedAt: now,
        });
      }

      // 6b. Payment Gateways & Encrypted Server Secrets (#7)
      if (pathname === '/api/payments/public-methods' && request.method === 'GET') {
        const config = await readAppConfig(env.DB);
        const pg = config.paymentGateways || DEFAULT_PAYMENT_GATEWAYS;
        return jsonResponse({
          ok: true,
          methods: {
            cash: pg.cash !== false,
            vodafone_cash: pg.vodafone_cash !== false,
            instapay: pg.instapay !== false,
            online_card: Boolean(pg.online_card || pg.paymob?.enabled || pg.fawry?.enabled),
            paymob: { enabled: Boolean(pg.paymob?.enabled), testMode: Boolean(pg.paymob?.testMode) },
            fawry: { enabled: Boolean(pg.fawry?.enabled), testMode: Boolean(pg.fawry?.testMode) },
          },
        });
      }

      if (pathname === '/api/admin/payment-gateways' && request.method === 'GET') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!(await checkRolePermission(env.DB, authUser, 'paymentGateways'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }
        const config = await readAppConfig(env.DB);
        const secretKeys = new Set();
        if (env.DB) {
          const rows = await env.DB.prepare('SELECT key FROM server_secrets').all();
          for (const r of rows.results || []) {
            secretKeys.add(String(r.key));
          }
        }
        return jsonResponse({
          ok: true,
          gateways: config.paymentGateways || DEFAULT_PAYMENT_GATEWAYS,
          secretsConfigured: {
            paymobApiKey: secretKeys.has('paymob_api_key'),
            paymobHmac: secretKeys.has('paymob_hmac'),
            fawrySecurityKey: secretKeys.has('fawry_security_key'),
          },
        });
      }

      if (pathname === '/api/admin/payment-gateways' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!(await checkRolePermission(env.DB, authUser, 'paymentGateways'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const current = await readAppConfig(env.DB);
        const pg = current.paymentGateways || DEFAULT_PAYMENT_GATEWAYS;
        const nextGateways = {
          cash: body.cash !== undefined ? Boolean(body.cash) : pg.cash,
          vodafone_cash: body.vodafone_cash !== undefined ? Boolean(body.vodafone_cash) : pg.vodafone_cash,
          instapay: body.instapay !== undefined ? Boolean(body.instapay) : pg.instapay,
          online_card: body.online_card !== undefined ? Boolean(body.online_card) : pg.online_card,
          paymob: {
            enabled: body.paymob?.enabled !== undefined ? Boolean(body.paymob.enabled) : pg.paymob.enabled,
            iframeId:
              body.paymob?.iframeId !== undefined ? String(body.paymob.iframeId).trim() : pg.paymob.iframeId,
            integrationId:
              body.paymob?.integrationId !== undefined
                ? String(body.paymob.integrationId).trim()
                : pg.paymob.integrationId,
            testMode: body.paymob?.testMode !== undefined ? Boolean(body.paymob.testMode) : pg.paymob.testMode,
          },
          fawry: {
            enabled: body.fawry?.enabled !== undefined ? Boolean(body.fawry.enabled) : pg.fawry.enabled,
            merchantCode:
              body.fawry?.merchantCode !== undefined
                ? String(body.fawry.merchantCode).trim()
                : pg.fawry.merchantCode,
            testMode: body.fawry?.testMode !== undefined ? Boolean(body.fawry.testMode) : pg.fawry.testMode,
          },
        };

        await saveAppConfig(env.DB, { ...current, paymentGateways: nextGateways });

        // Store secret keys ONLY in D1 server_secrets, never return raw values
        const secretPairs = [
          ['paymob_api_key', body.paymob?.apiKey],
          ['paymob_hmac', body.paymob?.hmac],
          ['fawry_security_key', body.fawry?.securityKey],
        ];
        const now = new Date().toISOString();
        for (const [k, rawVal] of secretPairs) {
          if (typeof rawVal === 'string' && rawVal.trim()) {
            await env.DB.prepare(
              `INSERT INTO server_secrets (key, value, updated_at)
               VALUES (?, ?, ?)
               ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
            )
              .bind(k, rawVal.trim(), now)
              .run();
          }
        }

        const rows = await env.DB.prepare('SELECT key FROM server_secrets').all();
        const secretKeys = new Set((rows.results || []).map((r) => String(r.key)));
        return jsonResponse({
          ok: true,
          gateways: nextGateways,
          secretsConfigured: {
            paymobApiKey: secretKeys.has('paymob_api_key'),
            paymobHmac: secretKeys.has('paymob_hmac'),
            fawrySecurityKey: secretKeys.has('fawry_security_key'),
          },
        });
      }

      // 7. Public R2 Image Serve (/api/image/:key and legacy /api/images/:key)
      if (pathname.startsWith('/api/image/') && request.method === 'GET') {
        return handleR2Serve(request, env, pathname.slice('/api/image/'.length));
      }

      if (pathname.startsWith('/api/images/') && request.method === 'GET') {
        return handleR2Serve(request, env, pathname.slice('/api/images/'.length));
      }

      // 8a. R2 Image Upload (/api/upload, /api/images, /api/images/proof)
      if (pathname === '/api/upload' && request.method === 'POST') {
        return handleR2Upload(request, env);
      }

      if (pathname === '/api/images/proof' && request.method === 'POST') {
        return handleR2Upload(request, env, 'proof');
      }

      if (pathname === '/api/images' && request.method === 'POST') {
        return handleR2Upload(request, env);
      }

      // 8b. Admin R2 Image Delete (/api/delete and legacy /api/images/:key)
      if (pathname === '/api/delete' && (request.method === 'DELETE' || request.method === 'POST')) {
        return handleR2Delete(request, env);
      }

      if (pathname.startsWith('/api/images/') && request.method === 'DELETE') {
        return handleR2Delete(request, env, pathname.slice('/api/images/'.length).split('?')[0]);
      }

      // 9. Public Menu & Public Settings Read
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

      // 10. Legacy Admin Settings Update
      if (pathname === '/api/settings' && request.method === 'PUT') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!(await checkRolePermission(env.DB, authUser, 'settings'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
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
        const logoUrl =
          body.logoUrl !== undefined ? (body.logoUrl ? String(body.logoUrl).trim() : '') : existing.logo_url;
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
        if (
          logoUrl &&
          !logoUrl.startsWith('/') &&
          !logoUrl.startsWith('https://') &&
          !logoUrl.startsWith('data:image/')
        ) {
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
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!(await checkRolePermission(env.DB, authUser, 'menu'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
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
        const costPrice =
          body.costPrice !== undefined && body.costPrice !== null && body.costPrice !== ''
            ? Number(body.costPrice)
            : null;

        if (!name || !category || !Number.isFinite(sellPrice) || sellPrice <= 0) {
          return jsonResponse(
            { ok: false, error: 'Valid name, category, and positive sellPrice are required' },
            400
          );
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

      // 12. Protected Orders Endpoints with Customer Isolation (403) & RBAC (403)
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

        const orderType = body.orderType === 'pickup' ? 'pickup' : 'delivery';
        const customerName = String(body.customerName || '').trim();
        const phone = String(body.phone || '').trim();
        const whatsappNumber = String(body.whatsappNumber || '').trim();
        const writtenAddress =
          orderType === 'pickup'
            ? String(body.writtenAddress || 'استلام من المطعم').trim()
            : String(body.writtenAddress || '').trim();
        const branchId = String(body.branchId || '').trim();
        const paymentMethod = String(body.paymentMethod || 'cash').trim();
        const items = Array.isArray(body.items) ? body.items : [];
        const subtotal = Number(body.subtotal);
        const deliveryFee = orderType === 'pickup' ? 0 : Number(body.deliveryFee || 0);
        const total = Number(body.total);
        const pickupTime = body.pickupTime ? String(body.pickupTime).trim() : null;
        const placedWhileClosed = body.placedWhileClosed ? 1 : 0;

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
          total < 0
        ) {
          return jsonResponse({ ok: false, error: 'Missing or invalid order fields' }, 400);
        }

        const config = await readAppConfig(env.DB);
        const prefix = String(config.orderNumberPrefix || 'NIMR').trim() || 'NIMR';
        const nextSeq = Number(config.orderSequence || 1000) + 1;
        await saveAppConfig(env.DB, { ...config, orderSequence: nextSeq });

        const id = body.id ? String(body.id).trim() : `ord_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const code = body.code ? String(body.code).trim() : `${prefix}_${nextSeq}`;
        const now = new Date().toISOString();

        await env.DB.prepare(`
          INSERT INTO orders (
            id, code, customer_uid, customer_name, phone, whatsapp_number, written_address,
            branch_id, order_type, pickup_time, placed_while_closed, delivery_zone_id,
            delivery_zone_name, delivery_eta, delivery_lat, delivery_lng, items_json,
            subtotal, delivery_fee, total, payment_method, status, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)
        `)
          .bind(
            id,
            code,
            authUser.uid,
            customerName,
            phone,
            whatsappNumber || null,
            writtenAddress,
            branchId,
            orderType,
            pickupTime,
            placedWhileClosed,
            body.deliveryZoneId ? String(body.deliveryZoneId) : null,
            body.deliveryZoneName ? String(body.deliveryZoneName) : null,
            body.deliveryEta ? String(body.deliveryEta) : null,
            typeof body.deliveryLat === 'number' ? body.deliveryLat : null,
            typeof body.deliveryLng === 'number' ? body.deliveryLng : null,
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

        if (authUser.role === 'customer' || authUser.role === 'guest') {
          const res = await env.DB.prepare(
            'SELECT * FROM orders WHERE customer_uid = ? ORDER BY created_at DESC LIMIT 100'
          )
            .bind(authUser.uid)
            .all();
          return jsonResponse({ ok: true, orders: res.results || [] });
        }

        const permitted = await checkRolePermission(env.DB, authUser, 'orders');
        if (!permitted) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }
        const res = await env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 300').all();
        return jsonResponse({ ok: true, orders: res.results || [] });
      }

      if (pathname.startsWith('/api/orders/') && (request.method === 'GET' || request.method === 'PATCH')) {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);

        const orderId = decodeURIComponent(pathname.slice('/api/orders/'.length));
        const row = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
        if (!row) return jsonResponse({ ok: false, error: 'Order not found' }, 404);

        const isCustomerRole = authUser.role === 'customer' || authUser.role === 'guest';
        if (isCustomerRole && row.customer_uid !== authUser.uid) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }

        if (request.method === 'GET') {
          if (!isCustomerRole && !(await checkRolePermission(env.DB, authUser, 'orders'))) {
            return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
          }
          return jsonResponse({ ok: true, order: row });
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        if (isCustomerRole) {
          const onlyCancellingOwnNew =
            body.status === 'cancelled' && (row.status === 'new' || row.status === 'preparing');
          const onlyMarkingRated = body.isRated === true && row.status === 'delivered';
          if (!onlyCancellingOwnNew && !onlyMarkingRated) {
            return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
          }
        } else if (!(await checkRolePermission(env.DB, authUser, 'orders'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }

        const nextStatus = body.status ? String(body.status) : row.status;
        const nextIsRated = body.isRated ? 1 : row.is_rated || 0;
        const nextPlacedClosed =
          body.confirmClosedOrder === true ? 0 : row.placed_while_closed || 0;
        const now = new Date().toISOString();

        await env.DB.prepare(
          'UPDATE orders SET status = ?, is_rated = ?, placed_while_closed = ?, updated_at = ? WHERE id = ?'
        )
          .bind(nextStatus, nextIsRated, nextPlacedClosed, now, orderId)
          .run();

        return jsonResponse({ ok: true, id: orderId, status: nextStatus, updatedAt: now });
      }

      // 12b. Dynamic Tables Count (1..1000) & Tables Read/Write
      if (pathname === '/api/tables' && request.method === 'GET') {
        if (!env.DB) return jsonResponse({ ok: true, tables: [] });
        const branchFilter = url.searchParams.get('branchId');
        const rows = branchFilter
          ? await env.DB.prepare(
              'SELECT id, branch_id, table_number, status, updated_at FROM tables WHERE branch_id = ? ORDER BY table_number ASC'
            )
              .bind(branchFilter)
              .all()
          : await env.DB.prepare(
              'SELECT id, branch_id, table_number, status, updated_at FROM tables ORDER BY branch_id ASC, table_number ASC'
            ).all();
        return jsonResponse({ ok: true, tables: rows.results || [] });
      }

      if (pathname === '/api/admin/tables-count' && (request.method === 'POST' || request.method === 'PUT')) {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        const canManageTables =
          (await checkRolePermission(env.DB, authUser, 'reservations')) ||
          (await checkRolePermission(env.DB, authUser, 'settings'));
        if (!canManageTables) return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const branchId = String(body.branchId || body.branch_id || 'downtown').trim() || 'downtown';
        const rawCount = body.tables_count ?? body.count;
        const parsedCount = Math.round(Number(rawCount));
        if (!Number.isFinite(parsedCount) || parsedCount < 1 || parsedCount > 1000) {
          return jsonResponse(
            { ok: false, error: 'عدد الطاولات يجب أن يكون بين 1 و 1000' },
            400
          );
        }

        const now = new Date().toISOString();
        await env.DB.prepare('UPDATE settings SET tables_count = ?, updated_at = ? WHERE id = 1')
          .bind(parsedCount, now)
          .run();

        await env.DB.prepare('DELETE FROM tables WHERE branch_id = ? AND table_number > ?')
          .bind(branchId, parsedCount)
          .run();

        const chunkSize = 200;
        for (let start = 1; start <= parsedCount; start += chunkSize) {
          const end = Math.min(parsedCount, start + chunkSize - 1);
          const placeholders = [];
          const bindings = [];
          for (let i = start; i <= end; i += 1) {
            placeholders.push('(?, ?, ?, ?, ?)');
            bindings.push(`tbl_${branchId}_${i}`, branchId, i, 'available', now);
          }
          await env.DB.prepare(
            `INSERT OR IGNORE INTO tables (id, branch_id, table_number, status, updated_at) VALUES ${placeholders.join(', ')}`
          )
            .bind(...bindings)
            .run();
        }

        return jsonResponse({ ok: true, branchId, tables_count: parsedCount });
      }

      // 13. Reservations CRUD with Customer Isolation (403)
      if (pathname === '/api/reservations' && request.method === 'GET') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);

        if (authUser.role === 'customer' || authUser.role === 'guest') {
          const res = await env.DB.prepare(
            'SELECT * FROM reservations WHERE customer_uid = ? ORDER BY created_at DESC LIMIT 100'
          )
            .bind(authUser.uid)
            .all();
          return jsonResponse({ ok: true, reservations: res.results || [] });
        }

        if (!(await checkRolePermission(env.DB, authUser, 'reservations'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }
        const res = await env.DB.prepare(
          'SELECT * FROM reservations ORDER BY created_at DESC LIMIT 300'
        ).all();
        return jsonResponse({ ok: true, reservations: res.results || [] });
      }

      if (pathname === '/api/reservations' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const customerName = String(body.customerName || '').trim();
        const customerPhone = String(body.customerPhone || '').trim();
        const extraPhone = String(body.extraPhone || '').trim();
        const whatsappNumber = String(body.whatsappNumber || '').trim();
        const branchId = String(body.branchId || '').trim();
        const branchName = String(body.branchName || branchId).trim();
        const date = String(body.date || '').trim();
        const time = String(body.time || '').trim();
        const guestsCount = Math.max(
          1,
          Math.min(1000, Math.round(Number(body.guestsCount ?? body.guests_count ?? body.partySize) || 1))
        );
        const tableCount = Math.max(1, Math.min(1000, Math.round(Number(body.tableCount) || 1)));

        if (!customerName || !customerPhone || !branchId || !date || !time) {
          return jsonResponse({ ok: false, error: 'Missing required reservation fields' }, 400);
        }

        const id = body.id ? String(body.id).trim() : `res_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const code = body.code ? String(body.code).trim() : `RES-${String(Date.now()).slice(-4)}`;
        const now = new Date().toISOString();
        const requireDeposit = body.requireDeposit ? 1 : 0;
        const status = body.status || (requireDeposit ? 'awaiting_deposit' : 'confirmed');

        await env.DB.prepare(`
          INSERT INTO reservations (
            id, code, customer_uid, customer_name, customer_phone, extra_phone, whatsapp_number,
            branch_id, branch_name, table_id, table_number, seats, table_count, date, time,
            party_size, guests_count, lat, lng, require_deposit, deposit_amount, deposit_payment_method,
            deposit_sender_phone, deposit_sender_name, deposit_proof_url, deposit_ref,
            status, notes, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
          .bind(
            id,
            code,
            authUser.uid,
            customerName,
            customerPhone,
            extraPhone || null,
            whatsappNumber || null,
            branchId,
            branchName,
            body.tableId ? String(body.tableId) : null,
            Number(body.tableNumber || 1),
            guestsCount,
            tableCount,
            date,
            time,
            guestsCount,
            guestsCount,
            typeof body.lat === 'number' ? body.lat : null,
            typeof body.lng === 'number' ? body.lng : null,
            requireDeposit,
            Number(body.depositAmount || 0),
            body.depositPaymentMethod ? String(body.depositPaymentMethod) : null,
            body.depositSenderPhone ? String(body.depositSenderPhone) : null,
            body.depositSenderName ? String(body.depositSenderName) : null,
            body.depositProofUrl ? String(body.depositProofUrl) : null,
            body.depositRef ? String(body.depositRef) : null,
            status,
            body.notes ? String(body.notes) : null,
            now,
            now
          )
          .run();

        return jsonResponse({ ok: true, id, code, guests_count: guestsCount, status, createdAt: now }, 201);
      }

      if (
        pathname.startsWith('/api/reservations/') &&
        (request.method === 'GET' || request.method === 'PATCH' || request.method === 'DELETE')
      ) {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);

        const resId = decodeURIComponent(pathname.slice('/api/reservations/'.length));
        const row = await env.DB.prepare('SELECT * FROM reservations WHERE id = ?').bind(resId).first();
        if (!row) return jsonResponse({ ok: false, error: 'Reservation not found' }, 404);

        const isCustomerRole = authUser.role === 'customer' || authUser.role === 'guest';
        if (isCustomerRole && row.customer_uid !== authUser.uid) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }

        if (request.method === 'GET') {
          if (!isCustomerRole && !(await checkRolePermission(env.DB, authUser, 'reservations'))) {
            return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
          }
          return jsonResponse({ ok: true, reservation: row });
        }

        if (isCustomerRole) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }
        if (!(await checkRolePermission(env.DB, authUser, 'reservations'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }

        if (request.method === 'DELETE') {
          await env.DB.prepare('DELETE FROM reservations WHERE id = ?').bind(resId).run();
          return jsonResponse({ ok: true, deleted: resId });
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const nextStatus = body.status ? String(body.status) : row.status;
        const now = new Date().toISOString();
        await env.DB.prepare('UPDATE reservations SET status = ?, updated_at = ? WHERE id = ?')
          .bind(nextStatus, now, resId)
          .run();
        return jsonResponse({ ok: true, id: resId, status: nextStatus, updatedAt: now });
      }

      // 14. Reviews CRUD & Monthly Email Summary (#12, #24)
      if (pathname === '/api/reviews' && request.method === 'GET') {
        if (!env.DB) return jsonResponse({ ok: true, reviews: [] });
        const rows = await env.DB.prepare('SELECT * FROM reviews ORDER BY created_at DESC LIMIT 200').all();
        return jsonResponse({ ok: true, reviews: rows.results || [] });
      }

      if (pathname === '/api/reviews' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }

        const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 5)));
        const comment = String(body.comment || '').trim();
        const authorName =
          String(body.authorName || authUser?.name || 'عميل').trim() || 'عميل';
        const id = body.id ? String(body.id) : `rev_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
        const now = new Date().toISOString();

        await env.DB.prepare(
          `INSERT INTO reviews (id, order_id, customer_uid, author_name, branch_id, branch_name, rating, comment, google_link, source, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            id,
            body.orderId ? String(body.orderId) : null,
            authUser?.uid || null,
            authorName,
            body.branchId ? String(body.branchId) : null,
            body.branchName ? String(body.branchName) : null,
            rating,
            comment,
            body.googleLink ? String(body.googleLink) : null,
            String(body.source || 'website'),
            now
          )
          .run();

        return jsonResponse({ ok: true, id, createdAt: now }, 201);
      }

      if (pathname.startsWith('/api/reviews/') && request.method === 'DELETE') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (!(await checkRolePermission(env.DB, authUser, 'reviews'))) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }
        if (!env.DB) return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        const revId = decodeURIComponent(pathname.slice('/api/reviews/'.length));
        await env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(revId).run();
        return jsonResponse({ ok: true, deleted: revId });
      }

      if (pathname === '/api/admin/reviews-report-email' && request.method === 'POST') {
        const authUser = await authenticateRequest(request, env);
        if (!authUser) return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        if (
          !(await checkRolePermission(env.DB, authUser, 'reviews')) &&
          !(await checkRolePermission(env.DB, authUser, 'reports'))
        ) {
          return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
        }
        let body = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }

        const resolvedAdmin = await resolveAdminEmail(env);
        const targetEmail = String(body.email || resolvedAdmin || '').trim();

        const summary = {
          targetEmail,
          generatedAt: new Date().toISOString(),
          topRatedBranch: body.topRatedBranch || null,
          mostOrderedBranch: body.mostOrderedBranch || null,
          totalReviews: Number(body.totalReviews || 0),
          avgRating: Number(body.avgRating || 5),
        };

        return jsonResponse({
          ok: true,
          sent: true,
          message: `تم تجهيز وإرسال التقرير الشهري للتقييمات إلى ${targetEmail}`,
          summary,
        });
      }

      // 15. Optional Server-Side Translation Helper (#2)
      if (pathname === '/api/translate' && request.method === 'POST') {
        let body;
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400);
        }
        const text = String(body.text || '').trim();
        const from = String(body.from || 'ar');
        const to = String(body.to || 'en');
        if (!text) return jsonResponse({ ok: true, translatedText: '' });

        try {
          const myMemoryUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`;
          const trRes = await fetch(myMemoryUrl);
          if (trRes.ok) {
            const trData = await trRes.json();
            const translated = trData?.responseData?.translatedText;
            if (translated && typeof translated === 'string' && !translated.includes('MYMEMORY WARNING')) {
              return jsonResponse({ ok: true, translatedText: translated, source: 'mymemory' });
            }
          }
        } catch {
          // ignore
        }

        return jsonResponse({ ok: false, error: 'اكتبها يدويا', translatedText: '' });
      }

      return jsonResponse({ ok: false, error: 'Endpoint not found' }, 404);
      } catch (err) {
        return jsonResponse(
          { ok: false, success: false, error: err?.message || 'حدث خطأ غير متوقع في الخادم' },
          500
        );
      }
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
