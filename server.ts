import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_WELCOME_MESSAGE = 'أهلا بيك في مطعم النمر';
const DEFAULT_NAME_AR = 'مطعم النمر';
const DEFAULT_NAME_EN = 'Al-Nimr Restaurant';
const MAX_LOGO_BYTES = 12 * 1024 * 1024;
const MAX_MENU_IMAGE_BYTES = 12 * 1024 * 1024;
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_IMAGE_TYPES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
]);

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
};

const DEFAULT_PAYMENT_GATEWAYS = {
  cash: true,
  vodafone_cash: true,
  instapay: true,
  online_card: true,
  kashier: { enabled: false, merchantId: '', testMode: true },
  paymob: { enabled: false, iframeId: '', integrationId: '', testMode: true },
  fawry: { enabled: false, merchantCode: '', testMode: true },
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
    orders_needed: 5 as number | null,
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

type UserRole = 'customer' | 'cashier' | 'delivery' | 'admin' | 'accountant' | 'sales' | 'warehouse';

const DEFAULT_PERMISSIONS_BY_ROLE: Record<string, any> = {
  customer: { viewOrders: false, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  delivery: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  cashier: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  accountant: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: true },
  sales: { viewOrders: true, editMenu: false, manageBranches: false, manageLoyalty: true, sendNotifications: true, viewReports: false },
  warehouse: { viewOrders: false, editMenu: true, manageBranches: false, manageLoyalty: false, sendNotifications: false, viewReports: false },
  admin: { viewOrders: true, editMenu: true, manageBranches: true, manageLoyalty: true, sendNotifications: true, viewReports: true },
};

interface DevUserRecord {
  id: string;
  email: string;
  password_hash?: string;
  password_salt?: string;
  name: string;
  display_name?: string;
  display_name_set?: number;
  whatsapp_number?: string;
  role: string;
  provider?: string;
  avatar_url?: string | null;
  created_at: string;
  active?: number;
  permissions?: string;
}

interface DevAdminRecord {
  id: string;
  email: string;
  password_hash: string; // salt:hash
  created_at: number;
}

interface DevSettingsRecord {
  restaurant_name: string;
  restaurant_name_en: string;
  logo_url: string;
  logo_key: string;
  icon_192_key: string;
  icon_512_key: string;
  welcome_message: string;
  branding_version: number;
  hotline: string;
  whatsapp_number: string;
  address: string;
  tables_count: number;
  facebook_enabled: number;
  facebook_url: string;
  instagram_enabled: number;
  instagram_url: string;
  tiktok_enabled: number;
  tiktok_url: string;
  youtube_enabled: number;
  youtube_url: string;
  telegram_enabled: number;
  telegram_url: string;
  google_client_id: string;
  google_client_secret: string;
  updated_at: string;
}

interface DevOrderRecord {
  id: string;
  code: string;
  customer_uid: string;
  customer_name: string;
  phone: string;
  whatsapp_number?: string | null;
  written_address: string;
  branch_id: string;
  order_type: 'delivery' | 'pickup';
  pickup_time?: string | null;
  placed_while_closed: number;
  is_rated: number;
  delivery_zone_id?: string | null;
  delivery_zone_name?: string | null;
  delivery_eta?: string | null;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  items_json: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface DevReservationRecord {
  id: string;
  code: string;
  customer_uid: string;
  customer_name: string;
  customer_phone: string;
  extra_phone?: string | null;
  whatsapp_number?: string | null;
  branch_id: string;
  branch_name: string;
  table_id?: string | null;
  table_number: number;
  seats: number;
  table_count: number;
  date: string;
  time: string;
  party_size: number;
  guests_count: number;
  lat?: number | null;
  lng?: number | null;
  require_deposit: number;
  deposit_amount: number;
  deposit_payment_method?: string | null;
  deposit_sender_phone?: string | null;
  deposit_sender_name?: string | null;
  deposit_proof_url?: string | null;
  deposit_ref?: string | null;
  status: string;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

interface DevReviewRecord {
  id: string;
  order_id?: string | null;
  customer_uid?: string | null;
  author_name: string;
  branch_id?: string | null;
  branch_name?: string | null;
  rating: number;
  comment: string;
  google_link?: string | null;
  source: string;
  created_at: string;
}

interface ClientMeta {
  clientId: string;
  role: string;
  uid: string;
  phones: Set<string>;
  orderIds: Set<string>;
  isAlive: boolean;
}

interface RelayOrderPayload {
  id?: string;
  customerUid?: string;
  phone?: string;
  assignedDeliveryUid?: string;
}

interface IncomingWsMessage {
  type?: string;
  eventId?: string;
  senderClientId?: string;
  clientId?: string;
  role?: string;
  uid?: string;
  phones?: string[];
  orderIds?: string[];
  order?: RelayOrderPayload;
  previousStatus?: string;
  nextStatus?: string;
  reservation?: unknown;
}

function normalizePhone(raw?: string): string {
  if (!raw) return '';
  let digits = String(raw).replace(/[^\d]/g, '');
  if (digits.startsWith('20') && digits.length >= 12) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('1')) {
    digits = `0${digits}`;
  }
  return digits;
}

function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

function legacyHashPassword(password: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
}

function createSaltedPasswordHash(password: string): string {
  return bcrypt.hashSync(String(password), 8);
}

function verifySaltedPasswordHash(password: string, storedValue?: string): boolean {
  if (!storedValue) return false;
  if (storedValue.startsWith('$2a$') || storedValue.startsWith('$2b$') || storedValue.startsWith('$2y$')) {
    return bcrypt.compareSync(String(password), storedValue);
  }
  if (!storedValue.includes(':')) return false;
  const [salt, expected] = storedValue.split(':');
  if (!salt || !expected) return false;
  return constantTimeEqual(legacyHashPassword(password, salt), expected);
}

function verifyUserRowPassword(password: string, row?: DevUserRecord | null): boolean {
  if (!row || !row.password_hash) return false;
  if (
    row.password_hash.startsWith('$2a$') ||
    row.password_hash.startsWith('$2b$') ||
    row.password_hash.startsWith('$2y$') ||
    row.password_hash.includes(':')
  ) {
    return verifySaltedPasswordHash(password, row.password_hash);
  }
  if (row.password_salt) {
    return constantTimeEqual(legacyHashPassword(password, row.password_salt), row.password_hash);
  }
  return false;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

function signJwt(payload: Record<string, unknown>, secret: string, expiresInSeconds = 60 * 60 * 24 * 30): string {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const body = toBase64Url(JSON.stringify({ ...payload, exp }));
  const unsigned = `${header}.${body}`;
  const sig = toBase64Url(crypto.createHmac('sha256', secret).update(unsigned).digest());
  return `${unsigned}.${sig}`;
}

function verifyJwt(token: string, secret: string, maxGraceSeconds = 0): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const unsigned = `${headerB64}.${payloadB64}`;
  const expectedSig = toBase64Url(crypto.createHmac('sha256', secret).update(unsigned).digest());
  if (!constantTimeEqual(sigB64, expectedSig)) return null;
  try {
    const decoded = JSON.parse(fromBase64Url(payloadB64).toString('utf8')) as Record<string, unknown>;
    if (typeof decoded.exp === 'number' && decoded.exp + maxGraceSeconds < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function normalizeImageMime(mime?: string): string {
  const clean = String(mime || '').split(';')[0].trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  return clean;
}

function parseDataUrl(dataUrl?: string, maxBytes = MAX_LOGO_BYTES): { contentType: string; ext: string; buffer: Buffer } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const contentType = normalizeImageMime(match[1]);
  const ext = ALLOWED_IMAGE_TYPES.get(contentType);
  if (!ext) return null;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) return null;
  return { contentType, ext, buffer };
}

async function readWebRequest(req: express.Request): Promise<Request> {
  const origin = `http://${req.headers.host || 'localhost'}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) {
      v.forEach((item) => headers.append(k, item));
    } else if (typeof v === 'string') {
      headers.set(k, v);
    }
  }
  return new Request(`${origin}${req.originalUrl}`, {
    method: req.method,
    headers,
    body: Readable.toWeb(req) as unknown as ReadableStream,
    // @ts-expect-error Node fetch Request requires duplex for streaming bodies
    duplex: 'half',
  });
}

async function extractUploadedFile(
  file: unknown,
  maxBytes: number
): Promise<
  | { ok: true; contentType: string; ext: string; buffer: Buffer }
  | { ok: false; error: string }
> {
  if (!file || typeof file !== 'object' || typeof (file as Blob).arrayBuffer !== 'function') {
    return { ok: false, error: 'لم يتم إرفاق ملف صورة صالح.' };
  }
  const blob = file as Blob;
  const contentType = normalizeImageMime(blob.type);
  const ext = ALLOWED_IMAGE_TYPES.get(contentType);
  if (!ext) {
    return { ok: false, error: 'نوع الملف غير مدعوم. المسموح فقط: PNG, JPG, WEBP.' };
  }
  const buf = Buffer.from(await blob.arrayBuffer());
  if (buf.length === 0) {
    return { ok: false, error: 'ملف الصورة فارغ.' };
  }
  if (buf.length > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `حجم الصورة يتجاوز الحد الأقصى (${limitMb}MB).` };
  }
  return { ok: true, contentType, ext, buffer: buf };
}

function deterministicTranslate(text: string): string {
  const dictionary: [string, string][] = [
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const jwtSecret =
    process.env.JWT_SECRET?.trim() ||
    process.env.ADMIN_API_TOKEN?.trim() ||
    crypto.randomBytes(32).toString('hex');

  const devSettings: DevSettingsRecord = {
    restaurant_name: DEFAULT_NAME_AR,
    restaurant_name_en: DEFAULT_NAME_EN,
    logo_url: '',
    logo_key: '',
    icon_192_key: '',
    icon_512_key: '',
    welcome_message: DEFAULT_WELCOME_MESSAGE,
    branding_version: 1,
    hotline: '12554',
    whatsapp_number: '+201012345678',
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
    updated_at: new Date().toISOString(),
  };

  let devAppConfig = structuredClone(DEFAULT_APP_CONFIG);
  const devUsers = new Map<string, DevUserRecord>();
  const devAdmins = new Map<string, DevAdminRecord>();
  const devServerSecrets = new Map<string, string>();
  const devOrders: DevOrderRecord[] = [];
  const devReservations: DevReservationRecord[] = [];
  const devReviews: DevReviewRecord[] = [];
  const devTables: Array<{ id: string; branch_id: string; table_number: number; status: string; updated_at: string }> = [];
  const devImages = new Map<string, { contentType: string; buffer: Buffer }>();

  const initialAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const initialAdminToken = process.env.ADMIN_API_TOKEN?.trim() || '';
  if (initialAdminEmail && initialAdminToken) {
    devAdmins.set('admin1', {
      id: 'admin1',
      email: initialAdminEmail,
      password_hash: createSaltedPasswordHash(initialAdminToken),
      created_at: Date.now(),
    });
  }

  const resolveGoogleOAuthConfig = () => {
    const envClientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const envClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
    const dbClientId = devSettings.google_client_id.trim();
    const dbClientSecret = devSettings.google_client_secret.trim();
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
  };

  const authenticate = (req: express.Request, allowGraceSeconds = 0) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const configuredToken = process.env.ADMIN_API_TOKEN?.trim() || '';
    if (configuredToken && constantTimeEqual(token, configuredToken)) {
      const currentAdmin = devAdmins.get('admin1');
      return {
        uid: 'admin1',
        email: currentAdmin?.email || initialAdminEmail,
        name: 'الإدارة',
        role: 'admin',
        provider: 'token',
        whatsappNumber: '',
        displayNameSet: true,
      };
    }
    const payload = verifyJwt(token, jwtSecret, allowGraceSeconds);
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
  };

  type RoleSection = keyof typeof DEFAULT_ROLE_PERMISSIONS.admin;
  const checkRolePermission = (authUser: ReturnType<typeof authenticate>, sectionKey: RoleSection): boolean => {
    if (!authUser) return false;
    if (authUser.provider === 'token') return true;
    if (authUser.role === 'customer' || authUser.role === 'guest') return false;
    if (authUser.role === 'admin' && sectionKey === 'settings') return true;
    const matrix = devAppConfig.rolePermissions as Record<string, Record<string, boolean>>;
    const entry = matrix?.[authUser.role];
    if (!entry) return authUser.role === 'admin';
    return Boolean(entry[sectionKey]);
  };

  const clients = new Map<WebSocket, ClientMeta>();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, connectedClients: clients.size });
  });

  // Dynamic Manifest Endpoint (Never statically cached, maskable icons included)
  app.get('/manifest.json', (_req, res) => {
    const restaurantName = devSettings.restaurant_name || DEFAULT_NAME_AR;
    const ver = devSettings.branding_version || 1;
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.json({
      id: '/',
      name: restaurantName,
      short_name: restaurantName,
      description: devSettings.welcome_message || restaurantName,
      display: 'standalone',
      orientation: 'portrait',
      start_url: '/',
      scope: '/',
      theme_color: '#000000',
      background_color: '#000000',
      icons: [
        { src: `/api/branding/icon-192?v=${ver}`, sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: `/api/branding/icon-512?v=${ver}`, sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: `/api/branding/icon-192?v=${ver}`, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: `/api/branding/icon-512?v=${ver}`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    });
  });

  const serveBrandingAsset = (mode: 'logo' | '192' | '512', res: express.Response) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const candidateKeys = [
      mode === '192' ? devSettings.icon_192_key : '',
      mode === '512' ? devSettings.icon_512_key : '',
      devSettings.logo_key,
    ].filter(Boolean);

    for (const key of candidateKeys) {
      const obj = devImages.get(key);
      if (obj) {
        res.setHeader('Content-Type', obj.contentType);
        res.send(obj.buffer);
        return;
      }
    }

    const publicFile = path.resolve(
      __dirname,
      'public',
      mode === '192' ? 'pwa-192x192.png' : 'pwa-512x512.png'
    );
    if (fs.existsSync(publicFile)) {
      res.setHeader('Content-Type', 'image/png');
      res.sendFile(publicFile);
      return;
    }
    res.status(404).end();
  };

  app.get('/api/branding/logo', (_req, res) => serveBrandingAsset('logo', res));
  app.get('/api/branding/icon-192', (_req, res) => serveBrandingAsset('192', res));
  app.get('/api/branding/icon-512', (_req, res) => serveBrandingAsset('512', res));

  const extractR2KeyServer = (rawInput: unknown): string => {
    const raw = String(rawInput || '').trim();
    if (!raw) return '';
    if (raw.startsWith('/api/image/')) {
      return decodeURIComponent(raw.slice('/api/image/'.length).split('?')[0]);
    }
    if (raw.startsWith('/api/images/')) {
      return decodeURIComponent(raw.slice('/api/images/'.length).split('?')[0]);
    }
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      try {
        const u = new URL(raw);
        if (u.pathname.startsWith('/api/image/')) {
          return decodeURIComponent(u.pathname.slice('/api/image/'.length));
        }
        if (u.pathname.startsWith('/api/images/')) {
          return decodeURIComponent(u.pathname.slice('/api/images/'.length));
        }
        const parts = u.pathname.split('/').filter(Boolean);
        return decodeURIComponent(parts[parts.length - 1] || '');
      } catch {
        return raw;
      }
    }
    return decodeURIComponent(raw.split('?')[0]);
  };

  const serveR2DevImage = (req: express.Request, res: express.Response) => {
    const key = decodeURIComponent(String(req.params.key || '').split('?')[0]);
    if (!SAFE_KEY_PATTERN.test(key)) {
      res.status(400).json({ ok: false, error: 'Invalid image key' });
      return;
    }
    const item = devImages.get(key);
    if (!item) {
      res.status(404).json({ ok: false, error: 'Image not found' });
      return;
    }
    const isBrandAsset = key.startsWith('logo-') || key.startsWith('icon-');
    res.setHeader('Content-Type', item.contentType);
    res.setHeader(
      'Cache-Control',
      isBrandAsset ? 'no-cache, must-revalidate' : 'public, max-age=31536000, immutable'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(item.buffer);
  };

  app.get('/api/image/:key', serveR2DevImage);
  app.get('/api/images/:key', serveR2DevImage);

  const handleUploadR2DevImage = async (
    req: express.Request,
    res: express.Response,
    forcePurpose = ''
  ) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
      return;
    }
    const reqContentType = (req.headers['content-type'] || '').toLowerCase();
    let purpose = forcePurpose || String(req.query.purpose || '').trim();
    let buffer: Buffer;
    let contentType: string;
    let ext: string;

    if (reqContentType.includes('multipart/form-data')) {
      try {
        const webReq = await readWebRequest(req);
        const form = await webReq.formData();
        if (!purpose) {
          purpose = String(form.get('purpose') || '').trim();
        }
        if (purpose !== 'proof') {
          if (!checkRolePermission(authUser, 'menu') && !checkRolePermission(authUser, 'settings')) {
            res.status(403).json({ ok: false, success: false, error: 'Forbidden' });
            return;
          }
        }
        const uploaded = form.get('file') || form.get('image');
        const extracted = await extractUploadedFile(uploaded, MAX_MENU_IMAGE_BYTES);
        if (!extracted.ok) {
          res.status(400).json({ ok: false, success: false, error: extracted.error });
          return;
        }
        buffer = extracted.buffer;
        contentType = extracted.contentType;
        ext = extracted.ext;
      } catch {
        res.status(400).json({ ok: false, success: false, error: 'Invalid FormData' });
        return;
      }
    } else {
      if (purpose !== 'proof') {
        if (!checkRolePermission(authUser, 'menu') && !checkRolePermission(authUser, 'settings')) {
          res.status(403).json({ ok: false, success: false, error: 'Forbidden' });
          return;
        }
      }
      contentType = normalizeImageMime(reqContentType);
      const foundExt = ALLOWED_IMAGE_TYPES.get(contentType);
      if (!foundExt) {
        res.status(400).json({
          ok: false,
          success: false,
          error: 'نوع الملف غير مدعوم. المسموح فقط: PNG, JPG, WEBP.',
        });
        return;
      }
      const webReq = await readWebRequest(req);
      const buf = Buffer.from(await webReq.arrayBuffer());
      if (buf.length === 0 || buf.length > MAX_MENU_IMAGE_BYTES) {
        res.status(400).json({
          ok: false,
          success: false,
          error: 'ملف الصورة غير صالح.',
        });
        return;
      }
      buffer = buf;
      ext = foundExt;
    }

    const prefix = purpose === 'proof' ? 'proof' : 'img';
    const key = `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
    devImages.set(key, { contentType, buffer });
    res.status(201).json({ ok: true, success: true, key, url: `/api/image/${key}` });
  };

  app.post('/api/upload', (req, res) => void handleUploadR2DevImage(req, res));
  app.post('/api/images/proof', (req, res) => void handleUploadR2DevImage(req, res, 'proof'));
  app.post('/api/images', (req, res) => void handleUploadR2DevImage(req, res));

  const handleDeleteR2DevImage = (req: express.Request, res: express.Response) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'menu') && !checkRolePermission(authUser, 'settings')) {
      res.status(403).json({ ok: false, success: false, error: 'Forbidden' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawKey =
      req.params.key ||
      (typeof req.query.key === 'string' ? req.query.key : '') ||
      (typeof req.query.url === 'string' ? req.query.url : '') ||
      body.key ||
      body.url ||
      '';
    const key = extractR2KeyServer(rawKey);
    if (!SAFE_KEY_PATTERN.test(key)) {
      res.status(400).json({ ok: false, success: false, error: 'Invalid image key' });
      return;
    }
    devImages.delete(key);
    res.json({ ok: true, success: true, deleted: key });
  };

  app.delete('/api/delete', handleDeleteR2DevImage);
  app.post('/api/delete', handleDeleteR2DevImage);
  app.delete('/api/image/:key', handleDeleteR2DevImage);
  app.delete('/api/images/:key', handleDeleteR2DevImage);

  app.get('/api/settings/public', (_req, res) => {
    const g = resolveGoogleOAuthConfig();
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.json({
      ok: true,
      welcome_message: devSettings.welcome_message || DEFAULT_WELCOME_MESSAGE,
      restaurant_name: devSettings.restaurant_name || DEFAULT_NAME_AR,
      restaurant_name_en: devSettings.restaurant_name_en || DEFAULT_NAME_EN,
      logo_url: devSettings.logo_url || '',
      branding_version: devSettings.branding_version,
      hotline: devSettings.hotline,
      whatsapp_number: devSettings.whatsapp_number,
      address: devSettings.address,
      tables_count: devSettings.tables_count,
      facebook_enabled: devSettings.facebook_enabled,
      facebook_url: devSettings.facebook_url,
      instagram_enabled: devSettings.instagram_enabled,
      instagram_url: devSettings.instagram_url,
      tiktok_enabled: devSettings.tiktok_enabled,
      tiktok_url: devSettings.tiktok_url,
      youtube_enabled: devSettings.youtube_enabled,
      youtube_url: devSettings.youtube_url,
      telegram_enabled: devSettings.telegram_enabled,
      telegram_url: devSettings.telegram_url,
      google_client_id: g.clientId,
      db_google_client_id: g.dbClientId,
      google_secret_configured: g.hasSecret,
      google_env_configured: g.hasEnvCredentials,
      google_oauth_configured: g.configured,
      updated_at: devSettings.updated_at,
    });
  });

  app.get('/api/config/public', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.json({
      ok: true,
      config: {
        ...devAppConfig,
        socialLinks: {
          ...devAppConfig.socialLinks,
          facebookEnabled: devSettings.facebook_enabled === 1,
          facebook: devSettings.facebook_url,
          instagramEnabled: devSettings.instagram_enabled === 1,
          instagram: devSettings.instagram_url,
          tiktokEnabled: devSettings.tiktok_enabled === 1,
          tiktok: devSettings.tiktok_url,
          youtubeEnabled: devSettings.youtube_enabled === 1,
          youtube: devSettings.youtube_url,
          telegramEnabled: devSettings.telegram_enabled === 1,
          telegram: devSettings.telegram_url,
        },
      },
    });
  });

  app.post('/api/admin/config', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'settings')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (body.availableTablesToShow !== undefined) {
      const av = Number(body.availableTablesToShow);
      if (!Number.isFinite(av) || av < 1 || av > 1000) {
        res.status(400).json({ ok: false, error: 'عدد الطاولات المعروض للعملاء يجب أن يكون بين 1 و 1000' });
        return;
      }
    }
    devAppConfig = {
      ...devAppConfig,
      ...body,
      socialLinks: { ...devAppConfig.socialLinks, ...(body.socialLinks || {}) },
      loyaltySettings: { ...devAppConfig.loyaltySettings, ...(body.loyaltySettings || {}) },
      rolePermissions: body.rolePermissions
        ? {
            delivery: { ...devAppConfig.rolePermissions.delivery, ...(body.rolePermissions.delivery || {}) },
            cashier: { ...devAppConfig.rolePermissions.cashier, ...(body.rolePermissions.cashier || {}) },
            admin: { ...devAppConfig.rolePermissions.admin, ...(body.rolePermissions.admin || {}) },
          }
        : devAppConfig.rolePermissions,
      paymentGateways: body.paymentGateways
        ? {
            ...devAppConfig.paymentGateways,
            ...body.paymentGateways,
            kashier: { ...devAppConfig.paymentGateways.kashier, ...(body.paymentGateways.kashier || {}) },
            paymob: { ...devAppConfig.paymentGateways.paymob, ...(body.paymentGateways.paymob || {}) },
            fawry: { ...devAppConfig.paymentGateways.fawry, ...(body.paymentGateways.fawry || {}) },
          }
        : devAppConfig.paymentGateways,
      notificationTemplates: Array.isArray(body.notificationTemplates)
        ? body.notificationTemplates
        : devAppConfig.notificationTemplates,
    };
    if (body.socialLinks && typeof body.socialLinks === 'object') {
      const sl = devAppConfig.socialLinks;
      devSettings.facebook_enabled = sl.facebookEnabled ? 1 : 0;
      devSettings.facebook_url = String(sl.facebook || '').trim();
      devSettings.instagram_enabled = sl.instagramEnabled ? 1 : 0;
      devSettings.instagram_url = String(sl.instagram || '').trim();
      devSettings.tiktok_enabled = sl.tiktokEnabled ? 1 : 0;
      devSettings.tiktok_url = String(sl.tiktok || '').trim();
      devSettings.youtube_enabled = sl.youtubeEnabled ? 1 : 0;
      devSettings.youtube_url = String(sl.youtube || '').trim();
      devSettings.telegram_enabled = sl.telegramEnabled ? 1 : 0;
      devSettings.telegram_url = String(sl.telegram || '').trim();
      devSettings.updated_at = new Date().toISOString();
    }
    res.json({ ok: true, config: devAppConfig });
  });

  app.get('/api/payments/public-methods', (_req, res) => {
    const pg = devAppConfig.paymentGateways;
    res.json({
      ok: true,
      methods: {
        cash: pg.cash !== false,
        vodafone_cash: pg.vodafone_cash !== false,
        instapay: pg.instapay !== false,
        online_card: Boolean(pg.online_card || pg.kashier?.enabled || pg.paymob?.enabled || pg.fawry?.enabled),
        kashier: { enabled: Boolean(pg.kashier?.enabled), testMode: Boolean(pg.kashier?.testMode) },
        paymob: { enabled: Boolean(pg.paymob?.enabled), testMode: Boolean(pg.paymob?.testMode) },
        fawry: { enabled: Boolean(pg.fawry?.enabled), testMode: Boolean(pg.fawry?.testMode) },
      },
    });
  });

  app.get('/api/admin/payment-gateways', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'paymentGateways')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    res.json({
      ok: true,
      gateways: devAppConfig.paymentGateways,
      secretsConfigured: {
        kashierApiKey: devServerSecrets.has('kashier_api_key'),
        kashierSecret: devServerSecrets.has('kashier_secret'),
        paymobApiKey: devServerSecrets.has('paymob_api_key'),
        paymobHmac: devServerSecrets.has('paymob_hmac'),
        fawrySecurityKey: devServerSecrets.has('fawry_security_key'),
      },
    });
  });

  app.post('/api/admin/payment-gateways', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'paymentGateways')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const body = req.body || {};
    const pg = devAppConfig.paymentGateways;
    devAppConfig.paymentGateways = {
      cash: body.cash !== undefined ? Boolean(body.cash) : pg.cash,
      vodafone_cash: body.vodafone_cash !== undefined ? Boolean(body.vodafone_cash) : pg.vodafone_cash,
      instapay: body.instapay !== undefined ? Boolean(body.instapay) : pg.instapay,
      online_card: body.online_card !== undefined ? Boolean(body.online_card) : pg.online_card,
      kashier: {
        enabled: body.kashier?.enabled !== undefined ? Boolean(body.kashier.enabled) : pg.kashier.enabled,
        merchantId: body.kashier?.merchantId !== undefined ? String(body.kashier.merchantId).trim() : pg.kashier.merchantId,
        testMode: body.kashier?.testMode !== undefined ? Boolean(body.kashier.testMode) : pg.kashier.testMode,
      },
      paymob: {
        enabled: body.paymob?.enabled !== undefined ? Boolean(body.paymob.enabled) : pg.paymob.enabled,
        iframeId: body.paymob?.iframeId !== undefined ? String(body.paymob.iframeId).trim() : pg.paymob.iframeId,
        integrationId:
          body.paymob?.integrationId !== undefined ? String(body.paymob.integrationId).trim() : pg.paymob.integrationId,
        testMode: body.paymob?.testMode !== undefined ? Boolean(body.paymob.testMode) : pg.paymob.testMode,
      },
      fawry: {
        enabled: body.fawry?.enabled !== undefined ? Boolean(body.fawry.enabled) : pg.fawry.enabled,
        merchantCode:
          body.fawry?.merchantCode !== undefined ? String(body.fawry.merchantCode).trim() : pg.fawry.merchantCode,
        testMode: body.fawry?.testMode !== undefined ? Boolean(body.fawry.testMode) : pg.fawry.testMode,
      },
    };

    const secretPairs: [string, unknown][] = [
      ['kashier_api_key', body.kashier?.apiKey],
      ['kashier_secret', body.kashier?.secretKey],
      ['paymob_api_key', body.paymob?.apiKey],
      ['paymob_hmac', body.paymob?.hmac],
      ['fawry_security_key', body.fawry?.securityKey],
    ];
    for (const [k, v] of secretPairs) {
      if (typeof v === 'string' && v.trim()) {
        devServerSecrets.set(k, v.trim());
      }
    }

    res.json({
      ok: true,
      gateways: devAppConfig.paymentGateways,
      secretsConfigured: {
        kashierApiKey: devServerSecrets.has('kashier_api_key'),
        kashierSecret: devServerSecrets.has('kashier_secret'),
        paymobApiKey: devServerSecrets.has('paymob_api_key'),
        paymobHmac: devServerSecrets.has('paymob_hmac'),
        fawrySecurityKey: devServerSecrets.has('fawry_security_key'),
      },
    });
  });

  app.post('/api/admin/branding', async (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'settings')) {
      res.status(403).json({ ok: false, success: false, error: 'Forbidden' });
      return;
    }
    const reqContentType = (req.headers['content-type'] || '').toLowerCase();
    const keysToDelete: string[] = [];

    if (reqContentType.includes('multipart/form-data')) {
      try {
        const webReq = await readWebRequest(req);
        const form = await webReq.formData();
        const formName = form.get('restaurantName');
        const formNameEn = form.get('restaurantNameEn');
        if (typeof formName === 'string' && formName.trim()) {
          devSettings.restaurant_name = formName.trim();
        }
        if (typeof formNameEn === 'string' && formNameEn.trim()) {
          devSettings.restaurant_name_en = formNameEn.trim();
        }

        if (form.get('restoreDefault') === 'true') {
          if (devSettings.logo_key) keysToDelete.push(devSettings.logo_key);
          if (devSettings.icon_192_key) keysToDelete.push(devSettings.icon_192_key);
          if (devSettings.icon_512_key) keysToDelete.push(devSettings.icon_512_key);
          devSettings.logo_url = '';
          devSettings.logo_key = '';
          devSettings.icon_192_key = '';
          devSettings.icon_512_key = '';
        } else {
          const logoFile = form.get('logo');
          if (logoFile && typeof logoFile === 'object' && typeof (logoFile as Blob).arrayBuffer === 'function') {
            const extracted = await extractUploadedFile(logoFile, MAX_LOGO_BYTES);
            if (!extracted.ok) {
              res.status(400).json({ ok: false, success: false, error: extracted.error });
              return;
            }
            const ts = Date.now();
            const newLogoKey = `logo-${ts}.${extracted.ext}`;
            devImages.set(newLogoKey, { contentType: extracted.contentType, buffer: extracted.buffer });
            if (devSettings.logo_key && devSettings.logo_key !== newLogoKey) {
              keysToDelete.push(devSettings.logo_key);
            }
            devSettings.logo_key = newLogoKey;
            devSettings.logo_url = `/api/image/${newLogoKey}`;

            const icon192File = form.get('icon192');
            if (icon192File && typeof icon192File === 'object' && typeof (icon192File as Blob).arrayBuffer === 'function') {
              const ext192 = await extractUploadedFile(icon192File, MAX_LOGO_BYTES);
              if (ext192.ok) {
                const key192 = `icon-192-${ts}.${ext192.ext}`;
                devImages.set(key192, { contentType: ext192.contentType, buffer: ext192.buffer });
                if (devSettings.icon_192_key && devSettings.icon_192_key !== key192) {
                  keysToDelete.push(devSettings.icon_192_key);
                }
                devSettings.icon_192_key = key192;
              }
            } else {
              if (devSettings.icon_192_key && devSettings.icon_192_key !== newLogoKey) {
                keysToDelete.push(devSettings.icon_192_key);
              }
              devSettings.icon_192_key = newLogoKey;
            }

            const icon512File = form.get('icon512');
            if (icon512File && typeof icon512File === 'object' && typeof (icon512File as Blob).arrayBuffer === 'function') {
              const ext512 = await extractUploadedFile(icon512File, MAX_LOGO_BYTES);
              if (ext512.ok) {
                const key512 = `icon-512-${ts}.${ext512.ext}`;
                devImages.set(key512, { contentType: ext512.contentType, buffer: ext512.buffer });
                if (devSettings.icon_512_key && devSettings.icon_512_key !== key512) {
                  keysToDelete.push(devSettings.icon_512_key);
                }
                devSettings.icon_512_key = key512;
              }
            } else {
              if (devSettings.icon_512_key && devSettings.icon_512_key !== newLogoKey) {
                keysToDelete.push(devSettings.icon_512_key);
              }
              devSettings.icon_512_key = newLogoKey;
            }
          }
        }
      } catch {
        res.status(400).json({ ok: false, success: false, error: 'Invalid FormData' });
        return;
      }
    } else {
      const body = req.body || {};
      if (body.restaurantName) devSettings.restaurant_name = String(body.restaurantName).trim();
      if (body.restaurantNameEn) devSettings.restaurant_name_en = String(body.restaurantNameEn).trim();

      if (body.restoreDefault) {
        if (devSettings.logo_key) keysToDelete.push(devSettings.logo_key);
        if (devSettings.icon_192_key) keysToDelete.push(devSettings.icon_192_key);
        if (devSettings.icon_512_key) keysToDelete.push(devSettings.icon_512_key);
        devSettings.logo_url = '';
        devSettings.logo_key = '';
        devSettings.icon_192_key = '';
        devSettings.icon_512_key = '';
      } else {
        const parsedLogo = body.logoDataUrl ? parseDataUrl(body.logoDataUrl, MAX_LOGO_BYTES) : null;
        if (body.logoDataUrl && !parsedLogo) {
          res.status(400).json({
            ok: false,
            success: false,
            error: 'صورة الشعار يجب أن تكون PNG/JPG/WEBP.',
          });
          return;
        }
        const ts = Date.now();
        if (parsedLogo) {
          const key = `logo-${ts}.${parsedLogo.ext}`;
          devImages.set(key, { contentType: parsedLogo.contentType, buffer: parsedLogo.buffer });
          if (devSettings.logo_key && devSettings.logo_key !== key) keysToDelete.push(devSettings.logo_key);
          devSettings.logo_key = key;
          devSettings.logo_url = `/api/image/${key}`;
          devSettings.icon_192_key = key;
          devSettings.icon_512_key = key;
        }
        const parsed192 = parseDataUrl(body.icon192DataUrl, MAX_LOGO_BYTES);
        if (parsed192) {
          const k192 = `icon-192-${ts}.png`;
          devImages.set(k192, { contentType: 'image/png', buffer: parsed192.buffer });
          if (devSettings.icon_192_key && devSettings.icon_192_key !== k192) {
            keysToDelete.push(devSettings.icon_192_key);
          }
          devSettings.icon_192_key = k192;
        }
        const parsed512 = parseDataUrl(body.icon512DataUrl, MAX_LOGO_BYTES);
        if (parsed512) {
          const k512 = `icon-512-${ts}.png`;
          devImages.set(k512, { contentType: 'image/png', buffer: parsed512.buffer });
          if (devSettings.icon_512_key && devSettings.icon_512_key !== k512) {
            keysToDelete.push(devSettings.icon_512_key);
          }
          devSettings.icon_512_key = k512;
        }
      }
    }

    for (const k of new Set(keysToDelete)) {
      devImages.delete(k);
    }

    devSettings.branding_version += 1;
    devSettings.updated_at = new Date().toISOString();

    res.json({
      ok: true,
      success: true,
      branding_version: devSettings.branding_version,
      restaurant_name: devSettings.restaurant_name,
      restaurant_name_en: devSettings.restaurant_name_en,
      logo_url: devSettings.logo_url,
      logo_key: devSettings.logo_key,
    });
  });

  app.delete('/api/admin/branding/logo', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'settings')) {
      res.status(403).json({ ok: false, success: false, error: 'Forbidden' });
      return;
    }
    for (const k of [devSettings.logo_key, devSettings.icon_192_key, devSettings.icon_512_key]) {
      if (k) devImages.delete(k);
    }
    devSettings.logo_url = '';
    devSettings.logo_key = '';
    devSettings.icon_192_key = '';
    devSettings.icon_512_key = '';
    devSettings.branding_version += 1;
    devSettings.updated_at = new Date().toISOString();
    res.json({
      ok: true,
      success: true,
      logo_url: '',
      branding_version: devSettings.branding_version,
    });
  });

  app.get('/api/admin/credentials', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (authUser.role !== 'admin') {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const adminRec = devAdmins.get('admin1');
    const userAdmin = Array.from(devUsers.values()).find((u) => u.role === 'admin');
    res.json({
      ok: true,
      email: adminRec?.email || userAdmin?.email || initialAdminEmail || authUser.email || '',
    });
  });

  app.post('/api/admin/change-credentials', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
      return;
    }
    if (authUser.role !== 'admin') {
      res.status(403).json({ ok: false, success: false, error: 'Forbidden' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword || '');
    const newEmail = String(req.body?.newEmail || '').trim().toLowerCase();
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!EMAIL_PATTERN.test(newEmail)) {
      res.status(400).json({ ok: false, success: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({
        ok: false,
        success: false,
        error: 'كلمة السر الجديدة يجب أن تكون 8 أحرف على الأقل.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({
        ok: false,
        success: false,
        error: 'تأكيد كلمة السر الجديدة غير متطابق.',
      });
      return;
    }
    if (!currentPassword) {
      res.status(400).json({ ok: false, success: false, error: 'يرجى إدخال كلمة السر الحالية.' });
      return;
    }

    const existingAdmin = devAdmins.get('admin1');
    const existingUserAdmin = Array.from(devUsers.values()).find(
      (u) => u.role === 'admin' && (u.id === authUser.uid || u.email.toLowerCase() === authUser.email.toLowerCase())
    );
    const configuredToken = process.env.ADMIN_API_TOKEN?.trim() || '';
    const tokenMatches = Boolean(configuredToken && constantTimeEqual(currentPassword, configuredToken));
    const hashMatches = Boolean(
      existingAdmin && verifySaltedPasswordHash(currentPassword, existingAdmin.password_hash)
    );
    const userHashMatches = Boolean(
      existingUserAdmin && verifyUserRowPassword(currentPassword, existingUserAdmin)
    );

    if (!tokenMatches && !hashMatches && !userHashMatches) {
      res.status(401).json({ ok: false, success: false, error: 'كلمة السر الحالية غير صحيحة.' });
      return;
    }

    const nextHash = createSaltedPasswordHash(newPassword);
    devAdmins.set('admin1', {
      id: 'admin1',
      email: newEmail,
      password_hash: nextHash,
      created_at: existingAdmin?.created_at || Date.now(),
    });
    if (existingUserAdmin) {
      devUsers.delete(existingUserAdmin.email.toLowerCase());
      devUsers.set(newEmail, {
        ...existingUserAdmin,
        email: newEmail,
        password_hash: nextHash,
        password_salt: '',
      });
    }

    res.json({
      ok: true,
      success: true,
      email: newEmail,
      message: 'تم تغيير باسورد الإدارة بنجاح، سجل دخولك من جديد',
    });
  });

  app.post('/api/admin/settings', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'settings')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const body = req.body || {};
    if (body.welcome_message !== undefined) {
      devSettings.welcome_message = String(body.welcome_message).trim() || DEFAULT_WELCOME_MESSAGE;
    }
    if (body.restaurant_name !== undefined) {
      devSettings.restaurant_name = String(body.restaurant_name).trim() || devSettings.restaurant_name;
    }
    if (body.restaurant_name_en !== undefined) {
      devSettings.restaurant_name_en =
        String(body.restaurant_name_en).trim() || devSettings.restaurant_name_en;
    }
    if (body.hotline !== undefined) {
      devSettings.hotline = String(body.hotline).trim() || devSettings.hotline;
    }
    if (body.whatsapp_number !== undefined) {
      devSettings.whatsapp_number = String(body.whatsapp_number).trim();
    }
    if (body.address !== undefined) {
      devSettings.address = String(body.address).trim();
    }
    if (body.facebook_enabled !== undefined) devSettings.facebook_enabled = body.facebook_enabled ? 1 : 0;
    if (body.facebook_url !== undefined) devSettings.facebook_url = String(body.facebook_url).trim();
    if (body.instagram_enabled !== undefined) devSettings.instagram_enabled = body.instagram_enabled ? 1 : 0;
    if (body.instagram_url !== undefined) devSettings.instagram_url = String(body.instagram_url).trim();
    if (body.tiktok_enabled !== undefined) devSettings.tiktok_enabled = body.tiktok_enabled ? 1 : 0;
    if (body.tiktok_url !== undefined) devSettings.tiktok_url = String(body.tiktok_url).trim();
    if (body.youtube_enabled !== undefined) devSettings.youtube_enabled = body.youtube_enabled ? 1 : 0;
    if (body.youtube_url !== undefined) devSettings.youtube_url = String(body.youtube_url).trim();
    if (body.telegram_enabled !== undefined) devSettings.telegram_enabled = body.telegram_enabled ? 1 : 0;
    if (body.telegram_url !== undefined) devSettings.telegram_url = String(body.telegram_url).trim();
    if (body.google_client_id !== undefined) devSettings.google_client_id = String(body.google_client_id).trim();
    if (body.clear_google_secret === true) {
      devSettings.google_client_secret = '';
    } else if (body.google_client_secret !== undefined && String(body.google_client_secret).trim() !== '') {
      devSettings.google_client_secret = String(body.google_client_secret).trim();
    }

    devAppConfig.socialLinks = {
      facebookEnabled: devSettings.facebook_enabled === 1,
      facebook: devSettings.facebook_url,
      instagramEnabled: devSettings.instagram_enabled === 1,
      instagram: devSettings.instagram_url,
      tiktokEnabled: devSettings.tiktok_enabled === 1,
      tiktok: devSettings.tiktok_url,
      youtubeEnabled: devSettings.youtube_enabled === 1,
      youtube: devSettings.youtube_url,
      telegramEnabled: devSettings.telegram_enabled === 1,
      telegram: devSettings.telegram_url,
    };

    devSettings.branding_version += 1;
    devSettings.updated_at = new Date().toISOString();
    const g = resolveGoogleOAuthConfig();
    res.json({
      ok: true,
      welcome_message: devSettings.welcome_message,
      branding_version: devSettings.branding_version,
      facebook_enabled: devSettings.facebook_enabled,
      facebook_url: devSettings.facebook_url,
      instagram_enabled: devSettings.instagram_enabled,
      instagram_url: devSettings.instagram_url,
      tiktok_enabled: devSettings.tiktok_enabled,
      tiktok_url: devSettings.tiktok_url,
      youtube_enabled: devSettings.youtube_enabled,
      youtube_url: devSettings.youtube_url,
      telegram_enabled: devSettings.telegram_enabled,
      telegram_url: devSettings.telegram_url,
      google_client_id: g.clientId,
      db_google_client_id: devSettings.google_client_id,
      google_secret_configured: g.hasSecret,
      google_oauth_configured: g.configured,
      updatedAt: devSettings.updated_at,
    });
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    const hasAdmin =
      devAdmins.size > 0 || Array.from(devUsers.values()).some((u) => u.role === 'admin');
    res.json({ ok: true, setupRequired: !hasAdmin });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const hasAdmin =
      devAdmins.size > 0 || Array.from(devUsers.values()).some((u) => u.role === 'admin');
    if (hasAdmin) {
      res.status(403).json({ ok: false, error: 'Admin account is already configured.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || '');
    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ ok: false, error: 'كلمة السر يجب أن تكون 8 أحرف على الأقل.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ ok: false, error: 'كلمتا المرور غير متطابقتين.' });
      return;
    }
    devAdmins.set('admin1', {
      id: 'admin1',
      email,
      password_hash: createSaltedPasswordHash(password),
      created_at: Date.now(),
    });
    const userObj = {
      uid: 'admin1',
      email,
      name: 'الإدارة',
      role: 'admin',
      provider: 'email',
      displayNameSet: true,
    };
    const token = signJwt(userObj, jwtSecret);
    res.status(201).json({ ok: true, token, user: userObj, redirectTo: '/admin' });
  });

  app.post('/api/auth/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim();
    const whatsappNumber = String(req.body?.whatsappNumber || '').trim();
    if (!name || name.length < 2) {
      res.status(400).json({ ok: false, error: 'يرجى كتابة اسمك بالكامل (حرفين على الأقل).' });
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({ ok: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' });
      return;
    }
    if (devUsers.has(email)) {
      res.status(409).json({ ok: false, error: 'هذا البريد الإلكتروني مسجل بالفعل.' });
      return;
    }
    const id = `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const userRec: DevUserRecord = {
      id,
      email,
      password_hash: createSaltedPasswordHash(password),
      password_salt: '',
      name,
      display_name: name,
      display_name_set: 1,
      whatsapp_number: whatsappNumber,
      role: 'customer',
      provider: 'email',
      created_at: new Date().toISOString(),
    };
    devUsers.set(email, userRec);
    const userObj = {
      uid: id,
      email,
      name,
      role: 'customer',
      provider: 'email',
      whatsappNumber,
      displayNameSet: true,
    };
    const token = signJwt(userObj, jwtSecret);
    res.status(201).json({ ok: true, token, user: userObj, redirectTo: '/menu' });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ ok: false, error: 'الإيميل أو الباسورد غلط' });
      return;
    }

    const envAdminEmail = (process.env.ADMIN_EMAIL || 'khaledalnimr2212003@gmail.com').trim().toLowerCase();
    const envAdminPassword = (process.env.ADMIN_PASSWORD || process.env.ADMIN_API_TOKEN || '').trim();

    if (envAdminEmail && envAdminPassword && email === envAdminEmail && (password === envAdminPassword || constantTimeEqual(password, envAdminPassword))) {
      const userObj = {
        uid: 'admin1',
        email: envAdminEmail,
        name: 'خالد النمر (المالك)',
        role: 'admin',
        permissions: DEFAULT_ROLE_PERMISSIONS.admin,
        provider: 'email',
        displayNameSet: true,
      };
      const token = signJwt(userObj, jwtSecret);
      res.json({ ok: true, token, user: userObj, redirectTo: '/admin' });
      return;
    }

    const row = devUsers.get(email);
    if (row) {
      if (row.active === 0) {
        res.status(401).json({ ok: false, error: 'الحساب موقوف، تواصل مع الإدارة' });
        return;
      }
      const hashedInput = sha256Hex(password);
      const valid = constantTimeEqual(hashedInput, row.password_hash || '') || verifyUserRowPassword(password, row);
      if (!valid) {
        res.status(401).json({ ok: false, error: 'الإيميل أو الباسورد غلط' });
        return;
      }
      const resolvedRole = String(row.role || 'customer').toLowerCase();
      const parsedPerms = row.permissions ? (typeof row.permissions === 'string' ? JSON.parse(row.permissions) : row.permissions) : (DEFAULT_PERMISSIONS_BY_ROLE[resolvedRole as UserRole] || DEFAULT_PERMISSIONS_BY_ROLE.customer);
      const userObj = {
        uid: row.id,
        email: row.email,
        name: row.name || email.split('@')[0],
        role: resolvedRole,
        permissions: parsedPerms,
        provider: 'email',
        displayNameSet: true,
      };
      const token = signJwt(userObj, jwtSecret);
      const redirectTo = resolvedRole === 'admin' ? '/admin' : resolvedRole === 'cashier' || resolvedRole === 'delivery' || resolvedRole === 'accountant' || resolvedRole === 'sales' || resolvedRole === 'warehouse' ? '/cashier' : '/menu';
      res.json({ ok: true, token, user: userObj, redirectTo });
      return;
    }

    res.status(401).json({ ok: false, error: 'الإيميل أو الباسورد غلط' });
  });

  // Admin Users CRUD (/api/admin/users)
  app.get('/api/admin/users', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const users = Array.from(devUsers.values()).map(u => ({
      ...u,
      permissions: u.permissions ? (typeof u.permissions === 'string' ? JSON.parse(u.permissions) : u.permissions) : (DEFAULT_PERMISSIONS_BY_ROLE[u.role as UserRole] || DEFAULT_PERMISSIONS_BY_ROLE.customer)
    }));
    res.json({ ok: true, users });
  });

  app.post('/api/admin/users', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'cashier').trim();
    const permissions = req.body?.permissions ? req.body.permissions : (DEFAULT_PERMISSIONS_BY_ROLE[role as UserRole] || DEFAULT_PERMISSIONS_BY_ROLE.cashier);

    if (!name || !email || !password) {
      res.status(400).json({ ok: false, error: 'الاسم والإيميل وباسورد الحساب مطلوبين.' });
      return;
    }
    if (devUsers.has(email)) {
      res.status(400).json({ ok: false, error: 'الإيميل موجود قبل كده' });
      return;
    }
    const id = `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const hashedPassword = sha256Hex(password);
    const userRec = {
      id,
      name,
      email,
      password_hash: hashedPassword,
      role,
      permissions: typeof permissions === 'string' ? permissions : JSON.stringify(permissions),
      created_at: new Date().toISOString(),
      active: 1,
    };
    devUsers.set(email, userRec);
    res.status(201).json({ ok: true, success: true, message: 'تم إنشاء المستخدم بنجاح', id });
  });

  app.patch('/api/admin/users/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const targetId = req.params.id;
    let targetUser: any = null;
    for (const [em, u] of devUsers.entries()) {
      if (u.id === targetId) {
        targetUser = u;
        break;
      }
    }
    if (!targetUser) {
      res.status(404).json({ ok: false, error: 'المستخدم غير موجود' });
      return;
    }
    if (req.body?.name !== undefined) targetUser.name = String(req.body.name).trim();
    if (req.body?.role !== undefined) targetUser.role = String(req.body.role).trim();
    if (req.body?.active !== undefined) targetUser.active = req.body.active ? 1 : 0;
    if (req.body?.permissions !== undefined) targetUser.permissions = typeof req.body.permissions === 'string' ? req.body.permissions : JSON.stringify(req.body.permissions);

    res.json({ ok: true, success: true, message: 'تم تحديث المستخدم بنجاح' });
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const isOwner = authUser.uid === 'admin1' || authUser.email === (process.env.ADMIN_EMAIL || 'khaledalnimr2212003@gmail.com').toLowerCase();
    if (!isOwner) {
      res.status(403).json({ ok: false, error: 'معندكش صلاحية لحذف المستخدمين (الإدارة العليا فقط)' });
      return;
    }
    const targetId = req.params.id;
    if (targetId === 'admin1') {
      res.status(400).json({ ok: false, error: 'لا يمكن حذف حساب المالك الرئيسي' });
      return;
    }
    let foundEmail = '';
    for (const [em, u] of devUsers.entries()) {
      if (u.id === targetId) {
        foundEmail = em;
        break;
      }
    }
    if (foundEmail) {
      devUsers.delete(foundEmail);
      res.json({ ok: true, success: true, deleted: targetId });
      return;
    }
    res.status(404).json({ ok: false, error: 'المستخدم غير موجود' });
  });

  app.post('/api/admin/users/:id/reset-password', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser || authUser.role !== 'admin') {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const targetId = req.params.id;
    const newPassword = String(req.body?.newPassword || '').trim();
    if (newPassword.length < 4) {
      res.status(400).json({ ok: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف' });
      return;
    }
    let targetUser: any = null;
    for (const [em, u] of devUsers.entries()) {
      if (u.id === targetId) {
        targetUser = u;
        break;
      }
    }
    if (!targetUser) {
      res.status(404).json({ ok: false, error: 'المستخدم غير موجود' });
      return;
    }
    targetUser.password_hash = sha256Hex(newPassword);
    res.json({ ok: true, success: true, message: 'تم تغيير كلمة المرور بنجاح' });
  });

  app.post('/api/auth/refresh', (req, res) => {
    const authUser = authenticate(req, 60 * 60 * 24 * 30);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    let userObj = authUser;
    if (authUser.email) {
      const adminRec = devAdmins.get('admin1');
      if (adminRec && adminRec.email === authUser.email.toLowerCase()) {
        userObj = {
          uid: adminRec.id,
          email: adminRec.email,
          name: 'الإدارة',
          role: 'admin',
          provider: authUser.provider || 'email',
          whatsappNumber: '',
          displayNameSet: true,
        };
      } else {
        const row = devUsers.get(authUser.email.toLowerCase());
        if (row) {
          userObj = {
            uid: row.id,
            email: row.email,
            name: row.display_name || row.name || '',
            role: row.role,
            provider: row.provider || 'email',
            whatsappNumber: row.whatsapp_number || '',
            displayNameSet: row.display_name_set === 1,
          };
        }
      }
    }
    const freshToken = signJwt(userObj, jwtSecret);
    res.json({ ok: true, token: freshToken, user: userObj });
  });

  // Paymob Payment Gateway Server Endpoints
  app.post('/api/payment/paymob/create-session', async (req, res) => {
    try {
      const body = req.body || {};
      const amount = Number(body.amount || 0);
      const currency = String(body.currency || 'EGP');
      const orderCode = String(body.orderCode || `ORD-${Date.now()}`);
      const customerName = String(body.customerName || 'Customer');
      const customerEmail = String(body.customerEmail || 'customer@restaurant.local');
      const customerPhone = String(body.customerPhone || '01000000000');

      const apiKey = process.env.PAYMOB_API_KEY || devServerSecrets.get('paymob_api_key') || '';
      const integrationId = devAppConfig.paymentGateways?.paymob?.integrationId || '0';
      const iframeId = devAppConfig.paymentGateways?.paymob?.iframeId || '0';

      if (!apiKey || !integrationId || integrationId === '0' || integrationId === '') {
        const transactionRef = `PAYMOB-SIM-${Date.now().toString().slice(-6)}`;
        res.json({
          ok: true,
          simulated: true,
          transactionRef,
          message: 'تمت محاكاة جلسة Paymob بنجاح (بوابة الدفع غير مفعلة بالمفاتيح الحية بعد).',
        });
        return;
      }

      const authRes = await fetch('https://accept.paymob.com/api/auth/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: apiKey }),
      });
      const authData = await authRes.json() as any;
      if (!authData.token) {
        throw new Error('Paymob authentication failed');
      }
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
      const orderData = await orderRes.json() as any;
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
      const keyData = await keyRes.json() as any;
      const paymentKey = keyData.token;
      const checkoutUrl = `https://accept.paymob.com/api/acceptance/iframes/${iframeId}?payment_token=${paymentKey}`;

      res.json({
        ok: true,
        simulated: false,
        paymentKey,
        checkoutUrl,
        transactionRef: `PAYMOB-${orderId}`,
      });
    } catch (err: any) {
      const transactionRef = `PAYMOB-SIM-${Date.now().toString().slice(-6)}`;
      res.json({
        ok: true,
        simulated: true,
        transactionRef,
        error: err?.message,
        message: 'تمت محاكاة جلسة Paymob بنجاح (Fallback بسبب خطأ بالاتصال).',
      });
    }
  });

  app.post('/api/payment/paymob/webhook', (req, res) => {
    res.json({ ok: true, received: true });
  });

  app.post('/api/auth/complete-profile', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const displayName = String(req.body?.displayName || '').trim();
    const whatsappNumber =
      req.body?.whatsappNumber !== undefined
        ? String(req.body.whatsappNumber).trim()
        : authUser.whatsappNumber || '';
    if (!displayName || displayName.length < 2) {
      res.status(400).json({ ok: false, error: 'يرجى كتابة اسمك بالكامل.' });
      return;
    }
    if (authUser.email) {
      const existing = devUsers.get(authUser.email.toLowerCase());
      if (existing) {
        existing.name = displayName;
        existing.display_name = displayName;
        existing.display_name_set = 1;
        if (whatsappNumber) existing.whatsapp_number = whatsappNumber;
      }
    }
    const updatedUser = {
      ...authUser,
      name: displayName,
      whatsappNumber,
      displayNameSet: true,
    };
    const token = signJwt(updatedUser, jwtSecret);
    res.json({ ok: true, token, user: updatedUser });
  });

  app.post('/api/auth/guest', (_req, res) => {
    const guestUid = `guest_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const token = signJwt(
      { uid: guestUid, email: '', name: 'ضيف', role: 'guest', provider: 'guest', displayNameSet: true },
      jwtSecret,
      60 * 60 * 24 * 7
    );
    res.json({ ok: true, token, uid: guestUid });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = authenticate(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    let syncedUser = user;
    if (user.email && user.role !== 'guest' && user.provider !== 'token') {
      const adminRec = devAdmins.get('admin1');
      if (adminRec && adminRec.email === user.email.toLowerCase()) {
        syncedUser = { ...user, uid: adminRec.id, email: adminRec.email, role: 'admin', displayNameSet: true };
      } else {
        const row = devUsers.get(user.email.toLowerCase());
        if (row) {
          syncedUser = {
            ...user,
            uid: row.id,
            email: row.email,
            name: row.display_name || row.name || '',
            role: row.role,
            provider: row.provider || 'email',
            whatsappNumber: row.whatsapp_number || '',
            displayNameSet: row.display_name_set === 1,
          };
        }
      }
    }
    res.json({ ok: true, user: syncedUser });
  });

  app.get('/api/auth/google', (req, res) => {
    const googleCfg = resolveGoogleOAuthConfig();
    const isCheck = req.query.check === '1';

    if (!googleCfg.configured) {
      if (isCheck || (req.headers.accept || '').includes('application/json')) {
        res.status(503).json({
          ok: false,
          configured: false,
          error: 'مفاتيح تسجيل الدخول بجوجل غير مضافة بعد.',
        });
        return;
      }
      res.redirect('/login?google_auth=failed');
      return;
    }

    if (isCheck) {
      res.json({ ok: true, configured: true, url: '/api/auth/google' });
      return;
    }

    const origin = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
    let redirectUri = `${origin}/api/auth/google/callback`;
    const requestedRedirectUri = String(req.query.redirect_uri || '');
    if (requestedRedirectUri) {
      try {
        const parsed = new URL(requestedRedirectUri);
        if (parsed.pathname === '/api/auth/google/callback' && parsed.origin === `${req.protocol}://${req.get('host')}`) {
          redirectUri = parsed.toString();
        }
      } catch {
        // keep default
      }
    }

    const state = signJwt({ nonce: crypto.randomUUID(), purpose: 'google_oauth', redirectUri }, jwtSecret, 600);
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', googleCfg.clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('prompt', 'select_account');
    res.redirect(authUrl.toString());
  });

  app.get('/api/auth/google/callback', async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const googleCfg = resolveGoogleOAuthConfig();

    if (!code || !state || !googleCfg.configured) {
      res.redirect('/login?google_auth=failed');
      return;
    }
    const verified = verifyJwt(state, jwtSecret);
    if (!verified || verified.purpose !== 'google_oauth') {
      res.redirect('/login?google_auth=invalid_state');
      return;
    }
    const origin = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
    const redirectUri =
      typeof verified.redirectUri === 'string' && verified.redirectUri.endsWith('/api/auth/google/callback')
        ? verified.redirectUri
        : `${origin}/api/auth/google/callback`;
    try {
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
        res.redirect('/login?google_auth=token_error');
        return;
      }
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!profileRes.ok) {
        res.redirect('/login?google_auth=profile_error');
        return;
      }
      const profile = (await profileRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };
      const email = String(profile.email || '').trim().toLowerCase();
      if (!email) {
        res.redirect('/login?google_auth=no_email');
        return;
      }
      const adminRec = devAdmins.get('admin1');
      const existing = devUsers.get(email);
      let uid = existing ? existing.id : `usr_g_${crypto.randomBytes(4).toString('hex')}`;
      let role = existing ? existing.role : 'customer';
      let displayNameSet = false;
      let finalName = '';
      const whatsappNumber = existing?.whatsapp_number || '';

      if ((adminRec && adminRec.email === email) || existing?.role === 'admin') {
        uid = existing?.id || adminRec?.id || 'admin1';
        role = 'admin';
        displayNameSet = true;
        finalName = (existing?.display_name || existing?.name || 'الإدارة').trim();
      } else if (existing) {
        const savedDisplay = String(existing.display_name || '').trim();
        displayNameSet = Boolean(existing.display_name_set === 1 && savedDisplay.length >= 2);
        finalName = displayNameSet ? savedDisplay : '';
        devUsers.set(email, {
          ...existing,
          provider: 'google',
          avatar_url: profile.picture || null,
        });
      } else {
        devUsers.set(email, {
          id: uid,
          email,
          name: '',
          display_name: '',
          display_name_set: 0,
          whatsapp_number: '',
          role: 'customer',
          provider: 'google',
          avatar_url: profile.picture || null,
          created_at: new Date().toISOString(),
        });
      }

      const sessionToken = signJwt(
        {
          uid,
          email,
          name: finalName,
          role,
          provider: 'google',
          avatarUrl: profile.picture || null,
          whatsappNumber,
          displayNameSet,
        },
        jwtSecret
      );
      const targetPath =
        role === 'admin' ? '/admin' : role === 'cashier' || role === 'delivery' ? '/cashier' : '/menu';
      const needsParam = role === 'customer' && !displayNameSet ? '&needs_name=1' : '';
      res.redirect(`${targetPath}?token=${encodeURIComponent(sessionToken)}${needsParam}`);
    } catch {
      res.redirect('/login?google_auth=failed');
    }
  });

  // Protected Orders Routes with Customer Isolation (403) & RBAC (403)
  app.post('/api/orders', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const body = req.body || {};
    const orderType = body.orderType === 'pickup' ? 'pickup' : 'delivery';
    const customerName = String(body.customerName || '').trim();
    const phone = String(body.phone || '').trim();
    const whatsappNumber = String(body.whatsappNumber || '').trim();
    const writtenAddress =
      orderType === 'pickup'
        ? String(body.writtenAddress || 'استلام من المطعم').trim()
        : String(body.writtenAddress || '').trim();
    const branchId = String(body.branchId || '').trim();
    const items = Array.isArray(body.items) ? body.items : [];
    const subtotal = Number(body.subtotal);
    const deliveryFee = orderType === 'pickup' ? 0 : Number(body.deliveryFee || 0);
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
      total < 0
    ) {
      res.status(400).json({ ok: false, error: 'Missing or invalid order fields' });
      return;
    }

    const prefix = String(devAppConfig.orderNumberPrefix || 'NIMR').trim() || 'NIMR';
    devAppConfig.orderSequence = Number(devAppConfig.orderSequence || 1000) + 1;

    const id = body.id ? String(body.id).trim() : `ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const code = body.code ? String(body.code).trim() : `${prefix}_${devAppConfig.orderSequence}`;
    const now = new Date().toISOString();
    devOrders.unshift({
      id,
      code,
      customer_uid: authUser.uid,
      customer_name: customerName,
      phone,
      whatsapp_number: whatsappNumber || null,
      written_address: writtenAddress,
      branch_id: branchId,
      order_type: orderType,
      pickup_time: body.pickupTime ? String(body.pickupTime) : null,
      placed_while_closed: body.placedWhileClosed ? 1 : 0,
      is_rated: 0,
      delivery_zone_id: body.deliveryZoneId ? String(body.deliveryZoneId) : null,
      delivery_zone_name: body.deliveryZoneName ? String(body.deliveryZoneName) : null,
      delivery_eta: body.deliveryEta ? String(body.deliveryEta) : null,
      delivery_lat: typeof body.deliveryLat === 'number' ? body.deliveryLat : null,
      delivery_lng: typeof body.deliveryLng === 'number' ? body.deliveryLng : null,
      items_json: JSON.stringify(items),
      subtotal,
      delivery_fee: deliveryFee,
      total,
      payment_method: String(body.paymentMethod || 'cash'),
      status: 'new',
      created_at: now,
      updated_at: now,
    });
    res.status(201).json({ ok: true, id, code, createdAt: now });
  });

  app.get('/api/orders', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (authUser.role === 'customer' || authUser.role === 'guest') {
      res.json({
        ok: true,
        orders: devOrders.filter((o) => o.customer_uid === authUser.uid).slice(0, 100),
      });
      return;
    }
    if (!checkRolePermission(authUser, 'orders')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    res.json({ ok: true, orders: devOrders.slice(0, 300) });
  });

  app.get('/api/orders/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const order = devOrders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Order not found' });
      return;
    }
    const isCustomerRole = authUser.role === 'customer' || authUser.role === 'guest';
    if (isCustomerRole && order.customer_uid !== authUser.uid) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    if (!isCustomerRole && !checkRolePermission(authUser, 'orders')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    res.json({ ok: true, order });
  });

  app.patch('/api/orders/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const order = devOrders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Order not found' });
      return;
    }
    const isCustomerRole = authUser.role === 'customer' || authUser.role === 'guest';
    if (isCustomerRole && order.customer_uid !== authUser.uid) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const body = req.body || {};
    if (isCustomerRole) {
      const onlyCancellingOwnNew =
        body.status === 'cancelled' && (order.status === 'new' || order.status === 'preparing');
      const onlyMarkingRated = body.isRated === true && order.status === 'delivered';
      if (!onlyCancellingOwnNew && !onlyMarkingRated) {
        res.status(403).json({ ok: false, error: 'Forbidden' });
        return;
      }
    } else if (!checkRolePermission(authUser, 'orders')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    if (body.status) order.status = String(body.status);
    if (body.isRated === true) order.is_rated = 1;
    if (body.confirmClosedOrder === true) order.placed_while_closed = 0;
    order.updated_at = new Date().toISOString();
    res.json({ ok: true, id: order.id, status: order.status, updatedAt: order.updated_at });
  });

  app.get('/api/tables', (req, res) => {
    const branchFilter = typeof req.query.branchId === 'string' ? req.query.branchId : '';
    const filtered = branchFilter ? devTables.filter((tb) => tb.branch_id === branchFilter) : devTables;
    res.json({ ok: true, tables: filtered });
  });

  app.post('/api/admin/tables-count', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'reservations') && !checkRolePermission(authUser, 'settings')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const branchId = String(req.body?.branchId || req.body?.branch_id || 'downtown').trim() || 'downtown';
    const parsedCount = Math.round(Number(req.body?.tables_count ?? req.body?.count));
    if (!Number.isFinite(parsedCount) || parsedCount < 1 || parsedCount > 1000) {
      res.status(400).json({ ok: false, error: 'عدد الطاولات يجب أن يكون بين 1 و 1000' });
      return;
    }
    const now = new Date().toISOString();
    devSettings.tables_count = parsedCount;
    devSettings.updated_at = now;

    const existingMap = new Map(
      devTables.filter((tb) => tb.branch_id === branchId).map((tb) => [tb.table_number, tb])
    );
    for (let idx = devTables.length - 1; idx >= 0; idx -= 1) {
      if (devTables[idx].branch_id === branchId) devTables.splice(idx, 1);
    }
    for (let i = 1; i <= parsedCount; i += 1) {
      const prev = existingMap.get(i);
      devTables.push(
        prev || {
          id: `tbl_${branchId}_${i}`,
          branch_id: branchId,
          table_number: i,
          status: 'available',
          updated_at: now,
        }
      );
    }
    res.json({ ok: true, branchId, tables_count: parsedCount });
  });

  // Reservations CRUD with Customer Isolation (403)
  app.get('/api/reservations', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (authUser.role === 'customer' || authUser.role === 'guest') {
      res.json({
        ok: true,
        reservations: devReservations.filter((r) => r.customer_uid === authUser.uid).slice(0, 100),
      });
      return;
    }
    if (!checkRolePermission(authUser, 'reservations')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    res.json({ ok: true, reservations: devReservations.slice(0, 300) });
  });

  app.post('/api/reservations', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const body = req.body || {};
    const customerName = String(body.customerName || '').trim();
    const customerPhone = String(body.customerPhone || '').trim();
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
      res.status(400).json({ ok: false, error: 'Missing required reservation fields' });
      return;
    }

    const id = body.id ? String(body.id).trim() : `res_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const code = body.code ? String(body.code).trim() : `RES-${String(Date.now()).slice(-4)}`;
    const now = new Date().toISOString();
    const requireDeposit = body.requireDeposit ? 1 : 0;
    const status = String(body.status || (requireDeposit ? 'awaiting_deposit' : 'confirmed'));

    devReservations.unshift({
      id,
      code,
      customer_uid: authUser.uid,
      customer_name: customerName,
      customer_phone: customerPhone,
      extra_phone: body.extraPhone ? String(body.extraPhone).trim() : null,
      whatsapp_number: body.whatsappNumber ? String(body.whatsappNumber).trim() : null,
      branch_id: branchId,
      branch_name: branchName,
      table_id: body.tableId ? String(body.tableId) : null,
      table_number: Number(body.tableNumber || 1),
      seats: guestsCount,
      table_count: tableCount,
      date,
      time,
      party_size: guestsCount,
      guests_count: guestsCount,
      lat: typeof body.lat === 'number' ? body.lat : null,
      lng: typeof body.lng === 'number' ? body.lng : null,
      require_deposit: requireDeposit,
      deposit_amount: Number(body.depositAmount || 0),
      deposit_payment_method: body.depositPaymentMethod ? String(body.depositPaymentMethod) : null,
      deposit_sender_phone: body.depositSenderPhone ? String(body.depositSenderPhone) : null,
      deposit_sender_name: body.depositSenderName ? String(body.depositSenderName) : null,
      deposit_proof_url: body.depositProofUrl ? String(body.depositProofUrl) : null,
      deposit_ref: body.depositRef ? String(body.depositRef) : null,
      status,
      notes: body.notes ? String(body.notes) : null,
      created_at: now,
      updated_at: now,
    });

    res.status(201).json({ ok: true, id, code, guests_count: guestsCount, status, createdAt: now });
  });

  app.get('/api/reservations/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const row = devReservations.find((r) => r.id === req.params.id);
    if (!row) {
      res.status(404).json({ ok: false, error: 'Reservation not found' });
      return;
    }
    const isCustomerRole = authUser.role === 'customer' || authUser.role === 'guest';
    if (isCustomerRole && row.customer_uid !== authUser.uid) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    if (!isCustomerRole && !checkRolePermission(authUser, 'reservations')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    res.json({ ok: true, reservation: row });
  });

  app.patch('/api/reservations/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const row = devReservations.find((r) => r.id === req.params.id);
    if (!row) {
      res.status(404).json({ ok: false, error: 'Reservation not found' });
      return;
    }
    if (!checkRolePermission(authUser, 'reservations')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    if (req.body?.status) row.status = String(req.body.status);
    row.updated_at = new Date().toISOString();
    res.json({ ok: true, id: row.id, status: row.status, updatedAt: row.updated_at });
  });

  app.delete('/api/reservations/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'reservations')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const idx = devReservations.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Reservation not found' });
      return;
    }
    devReservations.splice(idx, 1);
    res.json({ ok: true, deleted: req.params.id });
  });

  // Reviews CRUD & Monthly Email Summary
  app.get('/api/reviews', (_req, res) => {
    res.json({ ok: true, reviews: devReviews.slice(0, 200) });
  });

  app.post('/api/reviews', (req, res) => {
    const authUser = authenticate(req);
    const body = req.body || {};
    const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 5)));
    const comment = String(body.comment || '').trim();
    const authorName = String(body.authorName || authUser?.name || 'عميل').trim() || 'عميل';
    const id = body.id ? String(body.id) : `rev_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();

    devReviews.unshift({
      id,
      order_id: body.orderId ? String(body.orderId) : null,
      customer_uid: authUser?.uid || null,
      author_name: authorName,
      branch_id: body.branchId ? String(body.branchId) : null,
      branch_name: body.branchName ? String(body.branchName) : null,
      rating,
      comment,
      google_link: body.googleLink ? String(body.googleLink) : null,
      source: String(body.source || 'website'),
      created_at: now,
    });
    res.status(201).json({ ok: true, id, createdAt: now });
  });

  app.delete('/api/reviews/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'reviews')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const idx = devReviews.findIndex((r) => r.id === req.params.id);
    if (idx !== -1) devReviews.splice(idx, 1);
    res.json({ ok: true, deleted: req.params.id });
  });

  app.post('/api/admin/reviews-report-email', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!checkRolePermission(authUser, 'reviews') && !checkRolePermission(authUser, 'reports')) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const adminRec = devAdmins.get('admin1');
    const targetEmail = String(req.body?.email || adminRec?.email || initialAdminEmail).trim();
    res.json({
      ok: true,
      sent: true,
      message: `تم تجهيز وإرسال التقرير الشهري للتقييمات إلى ${targetEmail}`,
      summary: {
        targetEmail,
        generatedAt: new Date().toISOString(),
        topRatedBranch: req.body?.topRatedBranch || null,
        mostOrderedBranch: req.body?.mostOrderedBranch || null,
        totalReviews: Number(req.body?.totalReviews || 0),
        avgRating: Number(req.body?.avgRating || 5),
      },
    });
  });

  app.post('/api/translate', async (req, res) => {
    const text = String(req.body?.text || '').trim();
    const from = String(req.body?.from || 'ar');
    const to = String(req.body?.to || 'en');
    if (!text) {
      res.json({ ok: true, translatedText: '' });
      return;
    }
    try {
      const trUrl = new URL('https://translate.googleapis.com/translate_a/single');
      trUrl.searchParams.set('client', 'gtx');
      trUrl.searchParams.set('sl', from);
      trUrl.searchParams.set('tl', to);
      trUrl.searchParams.set('dt', 't');
      trUrl.searchParams.set('q', text);
      const trRes = await fetch(trUrl.toString());
      if (trRes.ok) {
        const trData = (await trRes.json()) as unknown[];
        const chunks = Array.isArray(trData?.[0]) ? (trData[0] as unknown[][]) : [];
        const translated = chunks.map((c) => String(c?.[0] || '')).join('').trim();
        if (translated) {
          res.json({ ok: true, translatedText: translated, source: 'google_translate' });
          return;
        }
      }
    } catch {
      // fallback
    }
    res.json({
      ok: true,
      translatedText: deterministicTranslate(text),
      source: 'fallback',
    });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const parsed = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (parsed.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    clients.set(ws, {
      clientId: '',
      role: 'guest',
      uid: '',
      phones: new Set<string>(),
      orderIds: new Set<string>(),
      isAlive: true,
    });

    ws.on('pong', () => {
      const meta = clients.get(ws);
      if (meta) meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: IncomingWsMessage;
      try {
        msg = JSON.parse(raw.toString()) as IncomingWsMessage;
      } catch {
        return;
      }

      const meta = clients.get(ws);
      if (!meta || !msg.type) return;

      if (msg.type === 'register') {
        meta.clientId = String(msg.clientId || meta.clientId || '');
        meta.role = String(msg.role || 'guest');
        meta.uid = String(msg.uid || '');
        meta.phones = new Set(
          (Array.isArray(msg.phones) ? msg.phones : []).map(normalizePhone).filter(Boolean)
        );
        meta.orderIds = new Set(
          (Array.isArray(msg.orderIds) ? msg.orderIds : []).map((id) => String(id)).filter(Boolean)
        );
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'registered', clientId: meta.clientId }));
        }
        return;
      }

      if (
        msg.type === 'order:created' ||
        msg.type === 'order:status_changed' ||
        msg.type === 'order:updated' ||
        msg.type === 'reservation:created'
      ) {
        const serialized = JSON.stringify(msg);
        const order = msg.order;
        const orderPhone = normalizePhone(order?.phone);

        for (const [targetWs, targetMeta] of clients.entries()) {
          if (targetWs === ws || targetWs.readyState !== WebSocket.OPEN) continue;

          const isStaffCashierAdmin =
            targetMeta.role === 'cashier' || targetMeta.role === 'admin';

          if (msg.type === 'order:created' || msg.type === 'reservation:created') {
            if (isStaffCashierAdmin) {
              targetWs.send(serialized);
            }
            continue;
          }

          const isAssignedDelivery =
            targetMeta.role === 'delivery' &&
            Boolean(order?.assignedDeliveryUid) &&
            order?.assignedDeliveryUid === targetMeta.uid;

          const isMatchingCustomer =
            Boolean(order?.customerUid && targetMeta.uid && order.customerUid === targetMeta.uid) ||
            Boolean(orderPhone && targetMeta.phones.has(orderPhone)) ||
            Boolean(order?.id && targetMeta.orderIds.has(order.id));

          if (isStaffCashierAdmin || isAssignedDelivery || isMatchingCustomer) {
            targetWs.send(serialized);
          }
        }
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });

    ws.on('error', () => {
      clients.delete(ws);
    });
  });

  const heartbeat = setInterval(() => {
    for (const [ws, meta] of clients.entries()) {
      if (!meta.isAlive) {
        clients.delete(ws);
        ws.terminate();
        continue;
      }
      meta.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 30_000);

  httpServer.on('close', () => {
    clearInterval(heartbeat);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
          path: '/vite-hmr',
        },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
