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
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;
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

const DEFAULT_PAYMENT_GATEWAYS = {
  cash: true,
  vodafone_cash: true,
  instapay: true,
  online_card: true,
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

type UserRole = 'customer' | 'cashier' | 'delivery' | 'admin' | 'owner' | 'accountant' | 'sales' | 'warehouse' | 'hall_cashier' | 'delivery_cashier';

const DEFAULT_PERMISSIONS_BY_ROLE: Record<string, any> = {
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
  branch_id?: string;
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

  const SETTINGS_STORE_FILE = '/tmp/nimr-settings-store.json';
  const DEFAULT_SETTINGS_KV: Record<string, string> = {
    whatsapp_number: '01034285561',
    restaurant_name: DEFAULT_NAME_AR,
    restaurant_address: '',
    restaurant_phone: '12554',
    logo_url: '',
    delivery_fee: '25',
    min_order: '0',
    restaurant_commission_percent: '10',
    payment_gateway_active: 'manual',
    working_hours: '11:00 - 02:00',
    service_fee_percent: '12',
    service_fee_enabled: '1',
    tax_percent: '14',
    tax_enabled: '1',
  };
  let devSettingsKv: Record<string, string> = { ...DEFAULT_SETTINGS_KV };
  try {
    if (fs.existsSync(SETTINGS_STORE_FILE)) {
      const loaded = JSON.parse(fs.readFileSync(SETTINGS_STORE_FILE, 'utf8'));
      if (loaded && typeof loaded === 'object') {
        devSettingsKv = { ...DEFAULT_SETTINGS_KV, ...loaded };
      }
    }
  } catch {
    // ignore corrupt temp store
  }
  const applySettingsKvToDev = (kv: Record<string, string>) => {
    if (kv.restaurant_name !== undefined && kv.restaurant_name.trim()) devSettings.restaurant_name = kv.restaurant_name.trim();
    if (kv.restaurant_address !== undefined) devSettings.address = kv.restaurant_address.trim();
    if (kv.restaurant_phone !== undefined && kv.restaurant_phone.trim()) devSettings.hotline = kv.restaurant_phone.trim();
    if (kv.whatsapp_number !== undefined) devSettings.whatsapp_number = kv.whatsapp_number.trim();
    if (kv.logo_url !== undefined) devSettings.logo_url = kv.logo_url.trim();
    devSettings.updated_at = new Date().toISOString();
  };
  const persistSettingsKv = () => {
    try {
      fs.writeFileSync(SETTINGS_STORE_FILE, JSON.stringify(devSettingsKv, null, 2), 'utf8');
    } catch {
      // ignore fs error
    }
  };
  applySettingsKvToDev(devSettingsKv);

  let devAppConfig: typeof DEFAULT_APP_CONFIG & {
    vodafoneCashNumber?: string;
    instaPayNumber?: string;
  } = structuredClone(DEFAULT_APP_CONFIG);
  const devUsers = new Map<string, DevUserRecord>();
  const devAdmins = new Map<string, DevAdminRecord>();
  const devServerSecrets = new Map<string, string>();
  const devOrders: DevOrderRecord[] = [];
  const devReservations: DevReservationRecord[] = [];
  const devReviews: DevReviewRecord[] = [];
  const TABLES_STORE_FILE = '/tmp/nimr-tables-store.json';
  const PRODUCTS_STORE_FILE = '/tmp/nimr-products-store.json';
  const devTables: Array<{
    id: string;
    name?: string;
    branch_id: string;
    table_number: number;
    seats?: number;
    location?: string;
    type?: string;
    status: string;
    current_order_id?: string | null;
    opened_at?: string;
    cashier_email?: string;
    updated_at: string;
  }> = [];
  const devProducts: Array<Record<string, any>> = [];
  try {
    if (fs.existsSync(TABLES_STORE_FILE)) {
      const loaded = JSON.parse(fs.readFileSync(TABLES_STORE_FILE, 'utf8'));
      if (Array.isArray(loaded)) devTables.push(...loaded);
    }
  } catch { /* ignore */ }
  try {
    if (fs.existsSync(PRODUCTS_STORE_FILE)) {
      const loaded = JSON.parse(fs.readFileSync(PRODUCTS_STORE_FILE, 'utf8'));
      if (Array.isArray(loaded)) devProducts.push(...loaded);
    }
  } catch { /* ignore */ }
  const persistDevTables = () => {
    try { fs.writeFileSync(TABLES_STORE_FILE, JSON.stringify(devTables, null, 2), 'utf8'); } catch { /* ignore */ }
  };
  const persistDevProducts = () => {
    try { fs.writeFileSync(PRODUCTS_STORE_FILE, JSON.stringify(devProducts, null, 2), 'utf8'); } catch { /* ignore */ }
  };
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
    if (authUser.role === 'owner') return true;
    if (authUser.role === 'admin' && sectionKey === 'settings') return true;
    const matrix = devAppConfig.rolePermissions as Record<string, Record<string, boolean>>;
    const entry = matrix?.[authUser.role];
    if (!entry) return authUser.role === 'admin' || authUser.role === 'owner';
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

  app.get('/api/settings', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      success: true,
      settings: { ...devSettingsKv },
      ...devSettingsKv,
      updated_at: devSettings.updated_at,
    });
  });

  app.post('/api/settings', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول بحساب الإدارة.' });
      return;
    }
    const role = String(authUser.role || '').toLowerCase();
    if (role !== 'admin' && role !== 'owner' && authUser.provider !== 'token') {
      res.status(403).json({ ok: false, success: false, error: 'صلاحية الإدارة فقط لتعديل الإعدادات.' });
      return;
    }
    const isOwner =
      role === 'owner' ||
      String(authUser.email || '').toLowerCase() === 'admin@elmotam.com' ||
      authUser.provider === 'token';

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const OWNER_ONLY = new Set([
      'service_fee_percent',
      'service_fee_enabled',
      'tax_percent',
      'tax_enabled',
    ]);
    const ALLOWED = new Set([
      'whatsapp_number',
      'restaurant_name',
      'restaurant_name_en',
      'restaurant_address',
      'restaurant_phone',
      'logo_url',
      'delivery_fee',
      'min_order',
      'restaurant_commission_percent',
      'payment_gateway_active',
      'working_hours',
      'vodafone_cash_number',
      'instapay_handle',
      'welcome_message',
      'service_fee_percent',
      'service_fee_enabled',
      'tax_percent',
      'tax_enabled',
    ]);
    const rawUpdates: Record<string, unknown> = {};
    if (typeof body.key === 'string' && body.value !== undefined) {
      rawUpdates[body.key.trim()] = body.value;
    } else if (body.settings && typeof body.settings === 'object') {
      Object.assign(rawUpdates, body.settings);
    } else {
      Object.assign(rawUpdates, body);
    }
    let changedCount = 0;
    for (const [k, v] of Object.entries(rawUpdates)) {
      const key = String(k || '').trim();
      if (!ALLOWED.has(key)) continue;
      if (OWNER_ONLY.has(key) && !isOwner) {
        res.status(403).json({ ok: false, success: false, error: 'تعديل إعدادات الضرائب والخدمة متاح للمالك فقط.' });
        return;
      }
      devSettingsKv[key] = v === null || v === undefined ? '' : String(v).trim();
      changedCount += 1;
    }
    if (changedCount === 0) {
      res.status(400).json({ ok: false, success: false, error: 'لا توجد إعدادات صالحة للحفظ.' });
      return;
    }
    applySettingsKvToDev(devSettingsKv);
    persistSettingsKv();
    // Keep devAppConfig synced as well
    if (devSettingsKv.vodafone_cash_number) devAppConfig.vodafoneCashNumber = devSettingsKv.vodafone_cash_number;
    if (devSettingsKv.instapay_handle) devAppConfig.instaPayNumber = devSettingsKv.instapay_handle;
    try {
      // Sync suiteStore & posStore if already initialized
      if (typeof suiteStore !== 'undefined' && suiteStore?.settings) {
        if (rawUpdates.restaurant_name !== undefined) suiteStore.settings.restaurantName = devSettingsKv.restaurant_name;
        if (rawUpdates.logo_url !== undefined) suiteStore.settings.logoUrl = devSettingsKv.logo_url;
        if (rawUpdates.whatsapp_number !== undefined) {
          suiteStore.settings.whatsappSupport = devSettingsKv.whatsapp_number;
          suiteStore.settings.whatsappReportPhone = devSettingsKv.whatsapp_number;
        }
        if (rawUpdates.vodafone_cash_number !== undefined) suiteStore.settings.vodafoneCashNumber = devSettingsKv.vodafone_cash_number;
        if (rawUpdates.instapay_handle !== undefined) suiteStore.settings.instapayHandle = devSettingsKv.instapay_handle;
        persistSuiteStore();
      }
      if (typeof posStore !== 'undefined' && posStore?.settings) {
        let posChanged = false;
        if (rawUpdates.restaurant_commission_percent !== undefined) {
          posStore.settings.deliveryCommissionValue = Number(devSettingsKv.restaurant_commission_percent) || 0;
          posChanged = true;
        }
        if (rawUpdates.service_fee_percent !== undefined) {
          posStore.settings.servicePercent = Math.max(0, Number(devSettingsKv.service_fee_percent) || 0);
          posChanged = true;
        }
        if (rawUpdates.service_fee_enabled !== undefined) {
          posStore.settings.serviceEnabled =
            devSettingsKv.service_fee_enabled !== '0' && devSettingsKv.service_fee_enabled !== 'false';
          posChanged = true;
        }
        if (rawUpdates.tax_percent !== undefined) {
          posStore.settings.taxPercent = Math.max(0, Number(devSettingsKv.tax_percent) || 0);
          posChanged = true;
        }
        if (rawUpdates.tax_enabled !== undefined) {
          posStore.settings.taxEnabled =
            devSettingsKv.tax_enabled !== '0' && devSettingsKv.tax_enabled !== 'false';
          posChanged = true;
        }
        if (posChanged) persistPosStore();
      }
    } catch {
      // ignore if companion store not yet initialized
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      success: true,
      message: 'تم الحفظ بنجاح',
      settings: { ...devSettingsKv },
      updated_at: devSettings.updated_at,
    });
  });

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
            owner: { ...DEFAULT_ROLE_PERMISSIONS.owner, ...(devAppConfig.rolePermissions.owner || {}), ...(body.rolePermissions.owner || {}) },
          }
        : devAppConfig.rolePermissions,
      paymentGateways: body.paymentGateways
        ? {
            ...devAppConfig.paymentGateways,
            ...body.paymentGateways,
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
        online_card: Boolean(pg.online_card || pg.paymob?.enabled || pg.fawry?.enabled),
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
    if (authUser.role !== 'admin' && authUser.role !== 'owner') {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const adminRec = devAdmins.get('admin1');
    const userAdmin = Array.from(devUsers.values()).find((u) => u.role === 'admin' || u.role === 'owner');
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
    if (authUser.role !== 'admin' && authUser.role !== 'owner') {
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
      (u) => (u.role === 'admin' || u.role === 'owner') && (u.id === authUser.uid || u.email.toLowerCase() === authUser.email.toLowerCase())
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
      devSettingsKv.restaurant_name = devSettings.restaurant_name;
    }
    if (body.restaurant_name_en !== undefined) {
      devSettings.restaurant_name_en =
        String(body.restaurant_name_en).trim() || devSettings.restaurant_name_en;
      devSettingsKv.restaurant_name_en = devSettings.restaurant_name_en;
    }
    if (body.hotline !== undefined) {
      devSettings.hotline = String(body.hotline).trim() || devSettings.hotline;
      devSettingsKv.restaurant_phone = devSettings.hotline;
    }
    if (body.whatsapp_number !== undefined) {
      devSettings.whatsapp_number = String(body.whatsapp_number).trim();
      devSettingsKv.whatsapp_number = devSettings.whatsapp_number;
    }
    if (body.address !== undefined) {
      devSettings.address = String(body.address).trim();
      devSettingsKv.restaurant_address = devSettings.address;
    }
    persistSettingsKv();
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
      devAdmins.size > 0 || Array.from(devUsers.values()).some((u) => u.role === 'admin' || u.role === 'owner');
    res.json({ ok: true, setupRequired: !hasAdmin });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const hasAdmin =
      devAdmins.size > 0 || Array.from(devUsers.values()).some((u) => u.role === 'admin' || u.role === 'owner');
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

  const staffLoginHandler = (req: any, res: any) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ ok: false, success: false, error: 'الايميل او الباسورد غلط' });
      return;
    }

    const envAdminEmail = (process.env.ADMIN_EMAIL || 'admin@elmotam.com').trim().toLowerCase();
    const envAdminPassword = (process.env.ADMIN_PASSWORD || process.env.ADMIN_API_TOKEN || 'Elmotam@2026').trim();

    if ((email === 'admin@elmotam.com' || email === envAdminEmail) && (constantTimeEqual(password, 'Elmotam@2026') || constantTimeEqual(password, envAdminPassword))) {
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
      const token = signJwt(userObj, jwtSecret);
      res.json({ ok: true, success: true, token, user: userObj, redirectTo: '/admin' });
      return;
    }

    const row = devUsers.get(email);
    if (row) {
      const hashedInput = sha256Hex(password);
      const valid = constantTimeEqual(hashedInput, row.password_hash || '') || verifyUserRowPassword(password, row);
      if (!valid) {
        res.status(401).json({ ok: false, success: false, error: 'الايميل او الباسورد غلط' });
        return;
      }
      const resolvedRole = String(row.role || 'cashier').toLowerCase();
      let parsedPerms = DEFAULT_PERMISSIONS_BY_ROLE[resolvedRole] || DEFAULT_PERMISSIONS_BY_ROLE.cashier;
      if (row.permissions) {
        try {
          parsedPerms = typeof row.permissions === 'string' ? JSON.parse(row.permissions) : row.permissions;
        } catch {
          // keep default
        }
      }
      const userObj = {
        uid: row.id,
        email: row.email,
        name: row.name || email.split('@')[0],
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
      const token = signJwt(userObj, jwtSecret);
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
      res.json({ ok: true, success: true, token, user: userObj, redirectTo });
      return;
    }

    res.status(401).json({ ok: false, success: false, error: 'الايميل او الباسورد غلط' });
  };

  app.post('/api/auth/login', staffLoginHandler);
  app.post('/api/login', staffLoginHandler);

  const RESERVED_ADMIN_EMAILS = new Set([
    'admin@elmotam.com',
    'khaledalnimr2212003@gmail.com',
  ]);

  const sanitizeDevUser = (u: DevUserRecord) => {
    let parsedPerms: any = DEFAULT_PERMISSIONS_BY_ROLE[String(u.role || 'cashier').toLowerCase()] || DEFAULT_PERMISSIONS_BY_ROLE.cashier;
    if (u.permissions) {
      try {
        parsedPerms = typeof u.permissions === 'string' ? JSON.parse(u.permissions) : u.permissions;
      } catch {
        // fallback to role default
      }
    }
    const branchVal = u.branch_id || '';
    return {
      id: u.id,
      uid: u.id,
      name: u.name || u.display_name || '',
      email: u.email,
      role: u.role || 'cashier',
      branch: branchVal,
      branchId: branchVal,
      preferredBranchId: branchVal,
      permissions: parsedPerms,
      created_at: u.created_at || '',
      active: u.active === 0 ? 0 : 1,
      verified: 1,
      status: u.active === 0 ? 'inactive' : 'active',
      email_verified: 1,
    };
  };

  const isAdminOrOwner = (authUser: any) =>
    Boolean(authUser && (authUser.role === 'admin' || authUser.role === 'owner' || authUser.provider === 'token'));

  // Admin Users CRUD (/api/admin/users and /api/users)
  const getUsersHandler = (req: any, res: any) => {
    const authUser = authenticate(req);
    if (!isAdminOrOwner(authUser)) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const users = Array.from(devUsers.values()).map(sanitizeDevUser);
    res.json({ ok: true, success: true, users });
  };

  const postUsersHandler = (req: any, res: any) => {
    const authUser = authenticate(req);
    if (!isAdminOrOwner(authUser)) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بإنشاء مستخدمين.' });
      return;
    }
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'cashier').trim().toLowerCase();
    const branch = String(req.body?.branch ?? req.body?.branchId ?? '').trim();
    const permissions =
      req.body?.permissions && typeof req.body.permissions === 'object'
        ? req.body.permissions
        : DEFAULT_PERMISSIONS_BY_ROLE[role as UserRole] || DEFAULT_PERMISSIONS_BY_ROLE.cashier;

    if (RESERVED_ADMIN_EMAILS.has(email)) {
      res.status(400).json({ ok: false, success: false, error: 'الايميل ده محجوز للادارة الرئيسية' });
      return;
    }

    if (!name || !email || !password) {
      res.status(400).json({ ok: false, success: false, error: 'الاسم والايميل والباسورد مطلوبين.' });
      return;
    }
    if (!EMAIL_PATTERN.test(email)) {
      res.status(400).json({ ok: false, success: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({ ok: false, success: false, error: 'كلمة المرور يجب ألا تقل عن 4 أحرف.' });
      return;
    }
    if (devUsers.has(email)) {
      res.status(400).json({ ok: false, success: false, error: 'الايميل موجود قبل كده' });
      return;
    }
    const id = `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const hashedPassword = sha256Hex(password);
    const userRec: DevUserRecord = {
      id,
      name,
      email,
      password_hash: hashedPassword,
      role,
      branch_id: branch,
      permissions: typeof permissions === 'string' ? permissions : JSON.stringify(permissions),
      created_at: new Date().toISOString(),
      active: 1,
    };
    devUsers.set(email, userRec);
    res.status(201).json({
      ok: true,
      success: true,
      message: 'تم انشاء المستخدم بنجاح',
      id,
      user: sanitizeDevUser(userRec),
    });
  };

  app.get('/api/admin/users', getUsersHandler);
  app.get('/api/users', getUsersHandler);

  app.post('/api/admin/users', postUsersHandler);
  app.post('/api/users', postUsersHandler);

  const patchUsersHandler = (req: any, res: any) => {
    const authUser = authenticate(req);
    if (!isAdminOrOwner(authUser)) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بتعديل المستخدمين.' });
      return;
    }
    const targetId = req.params.id;
    let targetUser: DevUserRecord | null = null;
    for (const [, u] of devUsers.entries()) {
      if (u.id === targetId) {
        targetUser = u;
        break;
      }
    }
    if (!targetUser) {
      res.status(404).json({ ok: false, success: false, error: 'المستخدم غير موجود' });
      return;
    }
    if (targetId === 'admin1' || RESERVED_ADMIN_EMAILS.has(String(targetUser.email || '').toLowerCase())) {
      res.status(403).json({ ok: false, success: false, error: 'لا يمكن تعديل حساب الإدارة الرئيسية' });
      return;
    }
    if (req.body?.name !== undefined) targetUser.name = String(req.body.name).trim();
    if (req.body?.role !== undefined) targetUser.role = String(req.body.role).trim().toLowerCase();
    if (req.body?.branch !== undefined || req.body?.branchId !== undefined) {
      targetUser.branch_id = String(req.body.branch ?? req.body.branchId ?? '').trim();
    }
    if (req.body?.active !== undefined) targetUser.active = req.body.active ? 1 : 0;
    if (req.body?.permissions !== undefined) {
      targetUser.permissions =
        typeof req.body.permissions === 'string'
          ? req.body.permissions
          : JSON.stringify(req.body.permissions);
    }

    res.json({ ok: true, success: true, message: 'تم تحديث المستخدم بنجاح', user: sanitizeDevUser(targetUser) });
  };

  const deleteUsersHandler = (req: any, res: any) => {
    const authUser = authenticate(req);
    if (!authUser || !isAdminOrOwner(authUser)) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بحذف المستخدمين.' });
      return;
    }
    const envAdminEmail = (process.env.ADMIN_EMAIL || 'admin@elmotam.com').toLowerCase();
    const authEmail = String(authUser.email || '').toLowerCase();
    const isOwner =
      authUser.uid === 'admin1' ||
      authUser.role === 'owner' ||
      authUser.provider === 'token' ||
      authEmail === envAdminEmail ||
      RESERVED_ADMIN_EMAILS.has(authEmail);
    if (!isOwner) {
      res.status(403).json({ ok: false, success: false, error: 'معندكش صلاحية لحذف المستخدمين (الإدارة العليا فقط)' });
      return;
    }
    const targetId = req.params.id;
    if (targetId === 'admin1') {
      res.status(400).json({ ok: false, success: false, error: 'لا يمكن حذف حساب المالك الرئيسي' });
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
      if (RESERVED_ADMIN_EMAILS.has(foundEmail.toLowerCase())) {
        res.status(403).json({ ok: false, success: false, error: 'لا يمكن حذف حساب الإدارة الرئيسية' });
        return;
      }
      devUsers.delete(foundEmail);
      res.json({ ok: true, success: true, deleted: targetId, message: 'تم حذف المستخدم بنجاح' });
      return;
    }
    res.status(404).json({ ok: false, success: false, error: 'المستخدم غير موجود' });
  };

  const resetPasswordHandler = (req: any, res: any) => {
    const authUser = authenticate(req);
    if (!isAdminOrOwner(authUser)) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بتغيير كلمة المرور.' });
      return;
    }
    const targetId = req.params.id;
    const newPassword = String(req.body?.newPassword || '').trim();
    if (newPassword.length < 4) {
      res.status(400).json({ ok: false, success: false, error: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف' });
      return;
    }
    let targetUser: DevUserRecord | null = null;
    for (const [, u] of devUsers.entries()) {
      if (u.id === targetId) {
        targetUser = u;
        break;
      }
    }
    if (!targetUser) {
      res.status(404).json({ ok: false, success: false, error: 'المستخدم غير موجود' });
      return;
    }
    if (targetId === 'admin1' || RESERVED_ADMIN_EMAILS.has(String(targetUser.email || '').toLowerCase())) {
      res.status(403).json({ ok: false, success: false, error: 'لا يمكن تغيير كلمة مرور حساب الإدارة الرئيسية من هنا' });
      return;
    }
    targetUser.password_hash = sha256Hex(newPassword);
    res.json({ ok: true, success: true, message: 'تم تغيير كلمة المرور بنجاح' });
  };

  app.patch('/api/admin/users/:id', patchUsersHandler);
  app.patch('/api/users/:id', patchUsersHandler);

  app.delete('/api/admin/users/:id', deleteUsersHandler);
  app.delete('/api/users/:id', deleteUsersHandler);

  app.post('/api/admin/users/:id/reset-password', resetPasswordHandler);
  app.post('/api/users/:id/reset-password', resetPasswordHandler);

  app.post('/api/auth/refresh', (req, res) => {
    const authUser = authenticate(req, 60 * 60 * 24 * 30);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    let userObj: Record<string, any> = authUser;
    if (authUser.email) {
      const adminRec = devAdmins.get('admin1');
      if ((adminRec && adminRec.email === authUser.email.toLowerCase()) || authUser.email.toLowerCase() === 'admin@elmotam.com') {
        userObj = {
          uid: adminRec?.id || 'admin1',
          email: adminRec?.email || 'admin@elmotam.com',
          name: 'خالد النمر (المالك)',
          role: 'owner',
          permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.owner, all: true },
          provider: authUser.provider || 'email',
          whatsappNumber: '',
          displayNameSet: true,
        };
      } else {
        const row = devUsers.get(authUser.email.toLowerCase());
        if (row) {
          let parsedPerms = DEFAULT_PERMISSIONS_BY_ROLE[String(row.role || 'cashier').toLowerCase()] || DEFAULT_PERMISSIONS_BY_ROLE.customer;
          if (row.permissions) {
            try {
              parsedPerms = typeof row.permissions === 'string' ? JSON.parse(row.permissions) : row.permissions;
            } catch {}
          }
          userObj = {
            uid: row.id,
            email: row.email,
            name: row.display_name || row.name || '',
            role: row.role,
            branch: row.branch_id || '',
            preferredBranchId: row.branch_id || '',
            permissions: parsedPerms,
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

  app.post('/api/payment/fawry/create-session', async (req, res) => {
    try {
      const body = req.body || {};
      const amount = Number(body.amount || 0);
      const orderCode = String(body.orderCode || `ORD-${Date.now()}`);
      const customerName = String(body.customerName || 'Customer');
      const customerEmail = String(body.customerEmail || 'customer@restaurant.local');
      const customerPhone = String(body.customerPhone || '01000000000');

      const merchantCode = process.env.FAWRY_MERCHANT_CODE || devAppConfig.paymentGateways?.fawry?.merchantCode || '';
      const securityKey = process.env.FAWRY_SECURITY_KEY || devServerSecrets.get('fawry_security_key') || '';
      const testMode = devAppConfig.paymentGateways?.fawry?.testMode !== false;

      if (!merchantCode || !securityKey) {
        const transactionRef = `FAWRY-SIM-${Date.now().toString().slice(-6)}`;
        res.json({
          ok: true,
          simulated: true,
          gateway: 'fawry',
          transactionRef,
          referenceNumber: transactionRef,
          message: 'تمت محاكاة الدفع عبر فوري بنجاح (بوابة فوري غير مفعلة بالمفاتيح الحية بعد).',
        });
        return;
      }

      const origin = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
      const returnUrl = String(body.returnUrl || `${origin}/track?code=${encodeURIComponent(orderCode)}`);
      const customerProfileId = String(body.customerId || customerPhone || 'guest');
      const formattedPrice = Number(amount || 0).toFixed(2);
      const signature = crypto
        .createHash('sha256')
        .update(`${merchantCode}${orderCode}${customerProfileId}${returnUrl}${orderCode}1${formattedPrice}${securityKey}`)
        .digest('hex');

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
      const fawryEndpoint = testMode
        ? 'https://atfawry.fawry.com/fawrypay-api/api/payments/init'
        : 'https://www.atfawry.com/fawrypay-api/api/payments/init';

      try {
        const fawryRes = await fetch(fawryEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(chargeRequest),
        });
        const fawryText = await fawryRes.text();
        if (fawryRes.ok && fawryText.startsWith('http')) {
          res.json({
            ok: true,
            simulated: false,
            gateway: 'fawry',
            checkoutUrl: fawryText.trim(),
            transactionRef: `FAWRY-${orderCode}`,
          });
          return;
        }
      } catch {}

      res.json({
        ok: true,
        simulated: true,
        gateway: 'fawry',
        chargeRequest,
        transactionRef: `FAWRY-REF-${orderCode}`,
        message: 'تم تجهيز طلب الدفع عبر فوري بنجاح.',
      });
    } catch (err: any) {
      const transactionRef = `FAWRY-SIM-${Date.now().toString().slice(-6)}`;
      res.json({
        ok: true,
        simulated: true,
        gateway: 'fawry',
        transactionRef,
        error: err?.message,
        message: 'تمت محاكاة جلسة فوري بنجاح (Fallback).',
      });
    }
  });

  app.post('/api/payment/fawry/webhook', (_req, res) => {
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
      if ((adminRec && adminRec.email === user.email.toLowerCase()) || user.email.toLowerCase() === 'admin@elmotam.com') {
        syncedUser = {
          ...user,
          uid: adminRec?.id || 'admin1',
          email: adminRec?.email || 'admin@elmotam.com',
          name: 'خالد النمر (المالك)',
          role: 'owner',
          permissions: { ...DEFAULT_PERMISSIONS_BY_ROLE.owner, all: true },
          displayNameSet: true,
        } as any;
      } else {
        const row = devUsers.get(user.email.toLowerCase());
        if (row) {
          let parsedPerms = DEFAULT_PERMISSIONS_BY_ROLE[String(row.role || 'cashier').toLowerCase()] || DEFAULT_PERMISSIONS_BY_ROLE.customer;
          if (row.permissions) {
            try {
              parsedPerms = typeof row.permissions === 'string' ? JSON.parse(row.permissions) : row.permissions;
            } catch {}
          }
          syncedUser = {
            ...user,
            uid: row.id,
            email: row.email,
            name: row.display_name || row.name || '',
            role: row.role,
            branch: row.branch_id || '',
            preferredBranchId: row.branch_id || '',
            permissions: parsedPerms,
            provider: row.provider || 'email',
            whatsappNumber: row.whatsapp_number || '',
            displayNameSet: row.display_name_set === 1,
          } as any;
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

      if ((adminRec && adminRec.email === email) || existing?.role === 'admin' || existing?.role === 'owner') {
        uid = existing?.id || adminRec?.id || 'admin1';
        role = existing?.role === 'admin' ? 'admin' : 'owner';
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
        role === 'admin' || role === 'owner'
          ? '/admin'
          : role === 'hall_cashier'
            ? '/hall-cashier'
            : role === 'delivery_cashier'
              ? '/delivery-cashier'
              : role === 'cashier' || role === 'delivery'
                ? '/cashier'
                : '/menu';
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
    persistDevTables();
    res.json({ ok: true, success: true, branchId, tables_count: parsedCount });
  });

  // ========== D1-COMPATIBLE PRODUCTS & TABLES CRUD (/api/products, /api/tables) ==========
  app.get('/api/products', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, success: true, products: devProducts });
  });

  app.post('/api/products', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول بحساب الإدارة.' });
      return;
    }
    const role = String(authUser.role || '').toLowerCase();
    if (role !== 'admin' && role !== 'owner' && authUser.provider !== 'token') {
      res.status(403).json({ ok: false, success: false, error: 'صلاحية الإدارة فقط لحفظ الأصناف.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const nameAr = String(body.name_ar ?? body.name ?? '').trim();
    const nameEn = String(body.name_en ?? body.nameEn ?? '').trim();
    const price = Number(body.price);
    if (!nameAr) {
      res.status(400).json({ ok: false, success: false, error: 'اسم الصنف بالعربي مطلوب.' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      res.status(400).json({ ok: false, success: false, error: 'سعر الصنف غير صالح.' });
      return;
    }
    const id = String(body.id || '').trim() || `prd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const product = {
      id,
      name: nameAr,
      name_ar: nameAr,
      nameEn,
      name_en: nameEn,
      desc: String(body.desc_ar ?? body.desc ?? '').trim(),
      descEn: String(body.desc_en ?? body.descEn ?? '').trim(),
      price,
      cost: body.cost !== undefined && body.cost !== null && body.cost !== '' ? Number(body.cost) : undefined,
      unit: body.unit ? String(body.unit).trim() : undefined,
      category: String(body.category || 'mains').trim(),
      image: String(body.image || '').trim(),
      stockQuantity: Number.isFinite(Number(body.stockQuantity ?? body.stock_quantity))
        ? Math.round(Number(body.stockQuantity ?? body.stock_quantity))
        : -1,
      isAvailable: body.isAvailable !== false && body.is_available !== 0,
      active: body.active !== false && body.active !== 0,
      pinnedBestSeller: Boolean(body.pinnedBestSeller || body.pinned_best_seller),
      bogoOffer: Boolean(body.bogoOffer || body.bogo_offer),
      updated_at: now,
    };
    const idx = devProducts.findIndex((p) => p.id === id);
    if (idx >= 0) devProducts[idx] = product;
    else devProducts.unshift(product);
    persistDevProducts();
    res.json({ ok: true, success: true, message: 'تم الحفظ بنجاح', product });
  });

  app.delete('/api/products/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح.' });
      return;
    }
    const role = String(authUser.role || '').toLowerCase();
    if (role !== 'admin' && role !== 'owner' && authUser.provider !== 'token') {
      res.status(403).json({ ok: false, success: false, error: 'صلاحية الإدارة فقط.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const idx = devProducts.findIndex((p) => p.id === id);
    if (idx >= 0) devProducts.splice(idx, 1);
    persistDevProducts();
    res.json({ ok: true, success: true, message: 'تم الحذف بنجاح', deleted: id });
  });

  app.post('/api/tables', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول.' });
      return;
    }
    const role = String(authUser.role || '').toLowerCase();
    const canEditType = role === 'owner' || role === 'admin' || role === 'hall_cashier' || role === 'cashier' || authUser.provider === 'token';
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const items = Array.isArray(body.tables) ? body.tables : [body];
    const now = new Date().toISOString();
    for (const t of items) {
      const branchId = String(t.branch_id || t.branchId || body.branchId || 'downtown').trim() || 'downtown';
      const tableNumber = Math.round(Number(t.table_number ?? t.tableNumber ?? 0)) || 0;
      const id = String(t.id || '').trim() || `tbl_${branchId}_${tableNumber || Date.now()}`;
      const idx = devTables.findIndex((x) => x.id === id);
      if (idx < 0 && devTables.length >= 100) {
        res.status(400).json({ ok: false, success: false, error: 'الحد الأقصى لعدد الطاولات هو 100 طاولة.' });
        return;
      }
      if ((t.type !== undefined || t.location !== undefined) && !canEditType) {
        res.status(403).json({ ok: false, success: false, error: 'تحديد أو تعديل نوع الطاولة متاح لكاشير الصالة والمالك فقط.' });
        return;
      }
      const existing = idx >= 0 ? devTables[idx] : null;
      const rawTypeVal = String(t.type || t.location || existing?.type || existing?.location || '').trim();
      const type = rawTypeVal === 'VIP' || rawTypeVal.toLowerCase() === 'vip' ? 'VIP' : rawTypeVal === 'تراس' || rawTypeVal.toLowerCase() === 'terrace' ? 'تراس' : 'عادية';
      const location = type === 'VIP' ? 'vip' : type === 'تراس' ? 'terrace' : 'indoor';
      const status = String(t.status || existing?.status || 'available').trim();
      const record = {
        id,
        name: String(t.name || existing?.name || (tableNumber ? `طاولة ${tableNumber}` : id)).trim(),
        branch_id: branchId,
        table_number: tableNumber,
        seats: Number(t.seats ?? existing?.seats ?? 4),
        location,
        type,
        status,
        current_order_id: status === 'available' ? null : (t.current_order_id ?? existing?.current_order_id ?? null),
        opened_at: status === 'available' ? '' : (t.opened_at !== undefined ? String(t.opened_at || '') : String(existing?.opened_at || '')),
        cashier_email: status === 'available' ? '' : (t.cashier_email !== undefined ? String(t.cashier_email || '') : String(existing?.cashier_email || '')),
        updated_at: now,
      };
      if (idx >= 0) devTables[idx] = { ...devTables[idx], ...record };
      else devTables.push(record);
    }
    persistDevTables();
    res.json({ ok: true, success: true, message: 'تم الحفظ بنجاح', tables: devTables });
  });

  app.patch('/api/tables/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول.' });
      return;
    }
    const role = String(authUser.role || '').toLowerCase();
    const canEditType = role === 'owner' || role === 'admin' || role === 'hall_cashier' || role === 'cashier' || authUser.provider === 'token';
    const id = String(req.params.id || '').trim();
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if ((body.type !== undefined || body.location !== undefined) && !canEditType) {
      res.status(403).json({ ok: false, success: false, error: 'تعديل نوع الطاولة متاح لكاشير الصالة والمالك فقط.' });
      return;
    }
    const now = new Date().toISOString();
    const idx = devTables.findIndex((x) => x.id === id);
    const existing = idx >= 0 ? devTables[idx] : null;
    const rawTypeVal = String(body.type || body.location || existing?.type || existing?.location || '').trim();
    const type = rawTypeVal === 'VIP' || rawTypeVal.toLowerCase() === 'vip' ? 'VIP' : rawTypeVal === 'تراس' || rawTypeVal.toLowerCase() === 'terrace' ? 'تراس' : 'عادية';
    const location = type === 'VIP' ? 'vip' : type === 'تراس' ? 'terrace' : 'indoor';
    const branchId = String(body.branch_id || body.branchId || existing?.branch_id || 'downtown').trim();
    const tableNumber = Number(body.table_number ?? body.tableNumber ?? existing?.table_number ?? 0) || 0;
    const status = String(body.status || existing?.status || 'available').trim();
    const record = {
      id,
      name: String(body.name || existing?.name || (tableNumber ? `طاولة ${tableNumber}` : id)).trim(),
      branch_id: branchId,
      table_number: tableNumber,
      seats: Number(body.seats ?? existing?.seats ?? 4),
      location,
      type,
      status,
      current_order_id: status === 'available' ? null : (body.current_order_id ?? existing?.current_order_id ?? null),
      opened_at:
        status === 'available'
          ? ''
          : body.opened_at !== undefined
          ? String(body.opened_at || '')
          : status === 'reserved' || status === 'occupied'
          ? existing?.opened_at || now
          : '',
      cashier_email: status === 'available' ? '' : String(body.cashier_email ?? existing?.cashier_email ?? authUser.email ?? ''),
      updated_at: now,
    };
    if (idx >= 0) devTables[idx] = record;
    else devTables.push(record);
    persistDevTables();
    res.json({ ok: true, success: true, message: 'تم الحفظ بنجاح', table: record });
  });

  app.delete('/api/tables/:id', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const idx = devTables.findIndex((x) => x.id === id);
    if (idx >= 0) devTables.splice(idx, 1);
    persistDevTables();
    res.json({ ok: true, success: true, message: 'تم الحذف بنجاح', deleted: id });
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
      const myMemoryUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`;
      const trRes = await fetch(myMemoryUrl);
      if (trRes.ok) {
        const trData = await trRes.json() as any;
        const translated = trData?.responseData?.translatedText;
        if (translated && typeof translated === 'string' && !translated.includes('MYMEMORY WARNING')) {
          res.json({ ok: true, translatedText: translated, source: 'mymemory' });
          return;
        }
      }
    } catch {
      // ignore
    }
    res.json({ ok: false, error: 'اكتبها يدويا', translatedText: '' });
  });

  // ============== POS SYSTEM (Hall Cashier, Delivery Cashier, Extras, Voids, Holds, Discounts, Transfers, Shift Closings) ==============
  const POS_SNAPSHOT_FILE = '/tmp/nimr-pos-store.json';
  const defaultPosSettings = {
    servicePercent: 12,
    serviceEnabled: true,
    taxPercent: 14,
    taxEnabled: true,
    deliveryCommissionType: 'percent',
    deliveryCommissionValue: 10,
    deliveryCommissionBase: 'total',
    managerOverrideLimit: 200,
    maxCashierDiscountPercent: 10,
    creditCustomers: [] as any[],
    promoCodes: [] as any[],
  };
  const createDefaultPosTables = () =>
    Array.from({ length: 20 }, (_, i) => ({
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
  const defaultPosExtras = [
    { id: 'ext_cheese', name: 'إضافة جبن', price: 15, appliesTo: 'all', required: false, active: true },
    { id: 'ext_sauce', name: 'إضافة صوص باربكيو', price: 10, appliesTo: 'all', required: false, active: true },
    { id: 'ext_no_onion', name: 'بدون بصل', price: 0, appliesTo: 'all', required: false, active: true },
    { id: 'ext_spicy', name: 'سبايسي', price: 0, appliesTo: 'all', required: false, active: true },
    { id: 'ext_large', name: 'حجم كبير', price: 30, appliesTo: 'all', required: false, active: true },
    { id: 'ext_light_sugar', name: 'سكر خفيف', price: 0, appliesTo: 'all', required: false, active: true },
  ];

  let posStore: {
    tables: any[];
    extras: any[];
    orders: any[];
    voidLogs: any[];
    holdLogs: any[];
    discountLogs: any[];
    transferLogs: any[];
    closings: any[];
    settings: any;
    shiftLocks: Record<string, any>;
  } = {
    tables: createDefaultPosTables(),
    extras: defaultPosExtras,
    orders: [],
    voidLogs: [],
    holdLogs: [],
    discountLogs: [],
    transferLogs: [],
    closings: [],
    settings: { ...defaultPosSettings },
    shiftLocks: {},
  };

  try {
    if (fs.existsSync(POS_SNAPSHOT_FILE)) {
      const loaded = JSON.parse(fs.readFileSync(POS_SNAPSHOT_FILE, 'utf-8'));
      if (loaded && Array.isArray(loaded.tables)) {
        posStore = { ...posStore, ...loaded, settings: { ...defaultPosSettings, ...(loaded.settings || {}) } };
      }
    }
  } catch {
    // start fresh
  }

  const persistPosStore = () => {
    try {
      fs.writeFileSync(POS_SNAPSHOT_FILE, JSON.stringify(posStore));
    } catch {
      // ignore disk errors
    }
  };

  const verifyDevManagerPassword = (password: string) => {
    const clean = String(password || '');
    if (!clean) return false;
    const envAdminPassword = (process.env.ADMIN_PASSWORD || process.env.ADMIN_API_TOKEN || 'Elmotam@2026').trim();
    if (constantTimeEqual(clean, 'Elmotam@2026') || constantTimeEqual(clean, envAdminPassword)) return true;
    const hashed = sha256Hex(clean);
    for (const u of devUsers.values()) {
      const r = String(u.role || '').toLowerCase();
      if (r === 'admin' || r === 'owner') {
        if (u.password_hash && constantTimeEqual(hashed, u.password_hash)) return true;
      }
    }
    return false;
  };

  const authPosStaff = (req: any) => {
    const u = authenticate(req);
    if (!u) return null;
    const r = String(u.role || '').toLowerCase();
    if (r === 'customer' || r === 'guest' || !r) return null;
    return u;
  };

  const isPosAdmin = (u: any) => Boolean(u && (u.role === 'admin' || u.role === 'owner' || u.provider === 'token'));
  const isPosOwner = (u: any) =>
    Boolean(u && (u.role === 'owner' || String(u.email || '').toLowerCase() === 'admin@elmotam.com' || u.provider === 'token'));
  const isPosHallOrOwner = (u: any) => {
    if (!u) return false;
    const r = String(u.role || '').toLowerCase();
    return r === 'owner' || r === 'admin' || r === 'hall_cashier' || r === 'cashier' || u.provider === 'token';
  };
  const normalizePosTableType = (rawType: unknown, rawArea: unknown) => {
    const val = String(rawType || rawArea || '').trim();
    if (val === 'VIP' || val.toLowerCase() === 'vip') return { type: 'VIP', area: 'vip' };
    if (val === 'تراس' || val.toLowerCase() === 'terrace') return { type: 'تراس', area: 'terrace' };
    return { type: 'عادية', area: 'indoor' };
  };
  const releaseDevTableAndHolds = (tableId: string, orderId?: string) => {
    const nowIso = new Date().toISOString();
    let changed = false;
    posStore.tables = posStore.tables.map((t) => {
      if ((tableId && t.id === tableId) || (orderId && t.activeOrderId === orderId)) {
        changed = true;
        return { ...t, status: 'available', activeOrderId: '', cleaningUntil: '', reservedBy: '', reservedAt: '' };
      }
      return t;
    });
    if (orderId) {
      for (const h of posStore.holdLogs) {
        if (h.orderId === orderId && !h.releasedAt) {
          h.releasedAt = nowIso;
          changed = true;
        }
      }
    }
    for (const dt of devTables) {
      if ((tableId && dt.id === tableId) || (orderId && dt.current_order_id === orderId)) {
        dt.status = 'available';
        dt.current_order_id = null;
        dt.opened_at = '';
        dt.cashier_email = '';
        dt.updated_at = nowIso;
      }
    }
    persistDevTables();
    if (changed) persistPosStore();
  };

  app.get('/api/pos/state', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const nowMs = Date.now();
    const openById = new Map<string, any>();
    const openByTable = new Map<string, any>();
    for (const ord of posStore.orders) {
      if (ord.type === 'hall' && ord.status === 'open') {
        openById.set(ord.id, ord);
        if (ord.tableId) openByTable.set(ord.tableId, ord);
      }
    }
    let sanitized = false;
    posStore.tables = posStore.tables.map((t) => {
      const norm = normalizePosTableType(t.type, t.area);
      let nextStatus = t.status || 'available';
      let nextActiveId = t.activeOrderId || '';
      let nextClean = t.cleaningUntil || '';
      if (nextStatus === 'cleaning' && (!nextClean || new Date(nextClean).getTime() <= nowMs)) {
        nextStatus = 'available';
        nextClean = '';
        sanitized = true;
      }
      if (nextStatus === 'occupied') {
        const match = (nextActiveId && openById.get(nextActiveId)) || openByTable.get(t.id);
        if (match) {
          nextActiveId = match.id;
        } else {
          nextStatus = 'available';
          nextActiveId = '';
          sanitized = true;
        }
      }
      return { ...t, type: norm.type, area: norm.area, status: nextStatus, activeOrderId: nextActiveId, cleaningUntil: nextClean };
    });
    if (sanitized) persistPosStore();
    const tables = posStore.tables;

    const admin = isPosAdmin(authUser);
    const orders = admin
      ? posStore.orders
      : authUser.role === 'delivery_cashier'
      ? posStore.orders.filter((o) => o.type === 'delivery' && o.cashierUid === authUser.uid)
      : authUser.role === 'hall_cashier'
      ? posStore.orders.filter((o) => o.type === 'hall' && o.cashierUid === authUser.uid)
      : posStore.orders.filter((o) => o.cashierUid === authUser.uid);
    const closings = admin ? posStore.closings : posStore.closings.filter((c) => c.cashierUid === authUser.uid);
    const voidLogs = admin ? posStore.voidLogs : posStore.voidLogs.filter((v) => v.cashierUid === authUser.uid);
    const holdLogs = admin ? posStore.holdLogs : posStore.holdLogs.filter((h) => h.cashierUid === authUser.uid);
    const discountLogs = admin ? posStore.discountLogs : posStore.discountLogs.filter((d) => d.cashierUid === authUser.uid);
    const transferLogs = admin ? posStore.transferLogs : posStore.transferLogs.filter((tr) => tr.cashierUid === authUser.uid);
    const shiftLocks = admin
      ? posStore.shiftLocks
      : posStore.shiftLocks[authUser.uid]
      ? { [authUser.uid]: posStore.shiftLocks[authUser.uid] }
      : {};

    const serviceEnabled =
      devSettingsKv.service_fee_enabled !== undefined
        ? devSettingsKv.service_fee_enabled !== '0' && devSettingsKv.service_fee_enabled !== 'false'
        : posStore.settings.serviceEnabled !== false;
    const taxEnabled =
      devSettingsKv.tax_enabled !== undefined
        ? devSettingsKv.tax_enabled !== '0' && devSettingsKv.tax_enabled !== 'false'
        : posStore.settings.taxEnabled !== false;
    const rawServicePct =
      devSettingsKv.service_fee_percent !== undefined ? Number(devSettingsKv.service_fee_percent) : Number(posStore.settings.servicePercent ?? 12);
    const rawTaxPct =
      devSettingsKv.tax_percent !== undefined ? Number(devSettingsKv.tax_percent) : Number(posStore.settings.taxPercent ?? 14);
    const effectiveSettings = {
      ...posStore.settings,
      serviceEnabled,
      taxEnabled,
      servicePercent: serviceEnabled ? Math.max(0, Number.isFinite(rawServicePct) ? rawServicePct : 0) : 0,
      taxPercent: taxEnabled ? Math.max(0, Number.isFinite(rawTaxPct) ? rawTaxPct : 0) : 0,
    };

    res.json({
      ok: true,
      success: true,
      tables,
      extras: posStore.extras,
      orders,
      voidLogs,
      holdLogs,
      discountLogs,
      transferLogs,
      closings,
      settings: effectiveSettings,
      shiftLocks,
    });
  });

  app.post('/api/pos/verify-manager', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const ok = verifyDevManagerPassword(req.body?.password);
    res.status(ok ? 200 : 403).json({ ok, success: ok, error: ok ? undefined : 'باسورد المدير غير صحيح' });
  });

  app.post('/api/pos/tables', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const id = String(req.body?.id || `tbl_${Date.now()}`).trim();
    const code = String(req.body?.code || '').trim();
    if (!code) {
      res.status(400).json({ ok: false, success: false, error: 'رقم الطاولة مطلوب' });
      return;
    }
    const idx = posStore.tables.findIndex((t) => t.id === id);
    if (idx < 0 && posStore.tables.length >= 100) {
      res.status(400).json({ ok: false, success: false, error: 'الحد الأقصى لعدد الطاولات هو 100 طاولة.' });
      return;
    }
    const existing = idx >= 0 ? posStore.tables[idx] : null;
    const norm = normalizePosTableType(req.body?.type ?? existing?.type, req.body?.area ?? existing?.area);
    const prevNorm = existing ? normalizePosTableType(existing.type, existing.area) : null;
    if ((!existing || (prevNorm && prevNorm.type !== norm.type)) && !isPosHallOrOwner(authUser)) {
      res.status(403).json({ ok: false, success: false, error: 'تحديد أو تعديل نوع الطاولة متاح لكاشير الصالة والمالك فقط.' });
      return;
    }
    const status = String(req.body?.status || existing?.status || 'available');
    const activeOrderId = status === 'available' ? '' : String(req.body?.activeOrderId ?? existing?.activeOrderId ?? '');
    const nextTable = {
      id,
      code,
      name: String(req.body?.name || existing?.name || code).trim(),
      seats: Number(req.body?.seats ?? existing?.seats) || 4,
      area: norm.area,
      type: norm.type,
      status,
      reservedBy: String(req.body?.reservedBy ?? existing?.reservedBy ?? ''),
      reservedAt: String(req.body?.reservedAt ?? existing?.reservedAt ?? ''),
      cleaningUntil: status === 'available' ? '' : String(req.body?.cleaningUntil ?? existing?.cleaningUntil ?? ''),
      activeOrderId,
      sortOrder: Number(req.body?.sortOrder ?? existing?.sortOrder) || posStore.tables.length + 1,
    };
    if (idx >= 0) posStore.tables[idx] = nextTable;
    else posStore.tables.push(nextTable);
    persistPosStore();
    res.json({ ok: true, success: true, id, table: nextTable });
  });

  app.delete('/api/pos/tables/:id', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser || !isPosAdmin(authUser)) {
      res.status(403).json({ ok: false, success: false, error: 'صلاحية الإدارة فقط' });
      return;
    }
    posStore.tables = posStore.tables.filter((t) => t.id !== req.params.id);
    persistPosStore();
    res.json({ ok: true, success: true });
  });

  app.post('/api/pos/release-table', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    if (!isPosHallOrOwner(authUser) || authUser.role === 'delivery_cashier') {
      res.status(403).json({ ok: false, success: false, error: 'تحرير الطاولة متاح لكاشير الصالة والمالك فقط.' });
      return;
    }
    const tableId = String(req.body?.tableId || req.body?.id || '').trim();
    if (!tableId) {
      res.status(400).json({ ok: false, success: false, error: 'معرف الطاولة مطلوب.' });
      return;
    }
    const tbl = posStore.tables.find((t) => t.id === tableId);
    const activeOrdId = tbl?.activeOrderId ? String(tbl.activeOrderId) : '';
    const nowIso = new Date().toISOString();
    posStore.orders = posStore.orders.map((o) => {
      if ((o.tableId === tableId || (activeOrdId && o.id === activeOrdId)) && o.status === 'open') {
        const hasValidItems = Array.isArray(o.items) && o.items.some((i: any) => !i.voided);
        return { ...o, status: hasValidItems ? 'closed' : 'voided', closedAt: nowIso, updatedAt: nowIso };
      }
      return o;
    });
    releaseDevTableAndHolds(tableId, activeOrdId || undefined);
    persistPosStore();
    res.json({ ok: true, success: true, tableId, status: 'available', message: 'تم تحرير الطاولة بنجاح.' });
  });

  app.post('/api/pos/extras', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser || !isPosAdmin(authUser)) {
      res.status(403).json({ ok: false, success: false, error: 'صلاحية الإدارة فقط' });
      return;
    }
    const id = String(req.body?.id || `ext_${Date.now()}`).trim();
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ ok: false, success: false, error: 'اسم الإضافة مطلوب' });
      return;
    }
    const nextExtra = {
      id,
      name,
      price: Number(req.body?.price) || 0,
      appliesTo: String(req.body?.appliesTo || 'all'),
      required: Boolean(req.body?.required),
      active: req.body?.active !== false,
    };
    const idx = posStore.extras.findIndex((e) => e.id === id);
    if (idx >= 0) posStore.extras[idx] = nextExtra;
    else posStore.extras.push(nextExtra);
    persistPosStore();
    res.json({ ok: true, success: true, id, extra: nextExtra });
  });

  app.delete('/api/pos/extras/:id', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser || !isPosAdmin(authUser)) {
      res.status(403).json({ ok: false, success: false, error: 'صلاحية الإدارة فقط' });
      return;
    }
    posStore.extras = posStore.extras.filter((e) => e.id !== req.params.id);
    persistPosStore();
    res.json({ ok: true, success: true });
  });

  app.post('/api/pos/settings', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser || !isPosAdmin(authUser)) {
      res.status(403).json({ ok: false, success: false, error: 'صلاحية الإدارة فقط' });
      return;
    }
    const body = req.body || {};
    const touchesTaxOrService =
      body.servicePercent !== undefined ||
      body.serviceEnabled !== undefined ||
      body.taxPercent !== undefined ||
      body.taxEnabled !== undefined;
    if (touchesTaxOrService && !isPosOwner(authUser)) {
      res.status(403).json({ ok: false, success: false, error: 'تعديل الضرائب ورسوم الخدمة متاح للمالك فقط.' });
      return;
    }
    posStore.settings = { ...defaultPosSettings, ...posStore.settings, ...body };
    if (touchesTaxOrService) {
      if (body.servicePercent !== undefined) devSettingsKv.service_fee_percent = String(Math.max(0, Number(body.servicePercent) || 0));
      if (body.serviceEnabled !== undefined) devSettingsKv.service_fee_enabled = body.serviceEnabled ? '1' : '0';
      if (body.taxPercent !== undefined) devSettingsKv.tax_percent = String(Math.max(0, Number(body.taxPercent) || 0));
      if (body.taxEnabled !== undefined) devSettingsKv.tax_enabled = body.taxEnabled ? '1' : '0';
      persistSettingsKv();
    }
    persistPosStore();
    res.json({ ok: true, success: true, settings: posStore.settings });
  });

  app.post('/api/pos/close-order', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const rawOrder = req.body?.order || null;
    const orderId = String(req.body?.orderId || rawOrder?.id || '').trim();
    if (!orderId) {
      res.status(400).json({ ok: false, success: false, error: 'معرف الأوردر مطلوب.' });
      return;
    }
    const idx = posStore.orders.findIndex((o) => o.id === orderId);
    const baseOrder = rawOrder || (idx >= 0 ? posStore.orders[idx] : null);
    if (!baseOrder) {
      res.status(404).json({ ok: false, success: false, error: 'الأوردر غير موجود.' });
      return;
    }
    if (!isPosAdmin(authUser) && idx >= 0 && posStore.orders[idx].cashierUid && posStore.orders[idx].cashierUid !== authUser.uid) {
      res.status(403).json({ ok: false, success: false, error: 'ممنوع إغلاق أوردر خاص بكاشير آخر.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const closedOrder = {
      ...baseOrder,
      payments: req.body?.payments || baseOrder.payments || [],
      paidBills: req.body?.paidBills || baseOrder.paidBills || {},
      status: 'closed',
      closedAt: baseOrder.closedAt || nowIso,
      updatedAt: nowIso,
    };
    if (idx >= 0) posStore.orders[idx] = closedOrder;
    else posStore.orders.unshift(closedOrder);
    const tableId = String(closedOrder.tableId || '');
    releaseDevTableAndHolds(tableId, orderId);
    persistPosStore();
    res.json({ ok: true, success: true, order: closedOrder, releasedTableId: tableId });
  });

  app.post('/api/pos/cancel-order', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const rawOrder = req.body?.order || null;
    const orderId = String(req.body?.orderId || rawOrder?.id || '').trim();
    if (!orderId) {
      res.status(400).json({ ok: false, success: false, error: 'معرف الأوردر مطلوب.' });
      return;
    }
    const idx = posStore.orders.findIndex((o) => o.id === orderId);
    const baseOrder = rawOrder || (idx >= 0 ? posStore.orders[idx] : null);
    if (!baseOrder) {
      res.status(404).json({ ok: false, success: false, error: 'الأوردر غير موجود.' });
      return;
    }
    if (!isPosAdmin(authUser) && idx >= 0 && posStore.orders[idx].cashierUid && posStore.orders[idx].cashierUid !== authUser.uid) {
      res.status(403).json({ ok: false, success: false, error: 'ممنوع إلغاء أوردر خاص بكاشير آخر.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const nextStatus = req.body?.status === 'cancelled' ? 'cancelled' : 'voided';
    const cancelledOrder = {
      ...baseOrder,
      status: nextStatus,
      closedAt: baseOrder.closedAt || nowIso,
      updatedAt: nowIso,
    };
    if (idx >= 0) posStore.orders[idx] = cancelledOrder;
    else posStore.orders.unshift(cancelledOrder);
    const tableId = String(cancelledOrder.tableId || '');
    releaseDevTableAndHolds(tableId, orderId);
    persistPosStore();
    res.json({ ok: true, success: true, order: cancelledOrder, releasedTableId: tableId });
  });

  app.post('/api/pos/orders', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const order = req.body?.order || req.body;
    if (!order || !order.id) {
      res.status(400).json({ ok: false, success: false, error: 'بيانات الأوردر ناقصة' });
      return;
    }
    const idx = posStore.orders.findIndex((o) => o.id === order.id);
    if (!isPosAdmin(authUser)) {
      if (idx >= 0 && posStore.orders[idx].cashierUid && posStore.orders[idx].cashierUid !== authUser.uid) {
        res.status(403).json({ ok: false, success: false, error: 'ممنوع تعديل أوردر خاص بكاشير آخر.' });
        return;
      }
      if ((req.body?.isNew || idx < 0) && posStore.shiftLocks[authUser.uid]?.locked) {
        res.status(403).json({ ok: false, success: false, error: 'تم تقفيل الشيفت الخاص بك. انتظر فتح شيفت جديد من الإدارة.' });
        return;
      }
      if (authUser.role === 'hall_cashier' && String(order.type || 'hall') !== 'hall') {
        res.status(403).json({ ok: false, success: false, error: 'كاشير الصالة لا يمكنه إنشاء أوردرات دليفري.' });
        return;
      }
      if (authUser.role === 'delivery_cashier' && String(order.type || 'delivery') !== 'delivery') {
        res.status(403).json({ ok: false, success: false, error: 'كاشير الدليفري لا يمكنه إنشاء أوردرات صالة.' });
        return;
      }
    }
    const nowIso = new Date().toISOString();
    const nextOrder = {
      ...order,
      cashierUid: !isPosAdmin(authUser) ? authUser.uid : String(order.cashierUid || authUser.uid),
      updatedAt: nowIso,
    };
    if (idx >= 0) posStore.orders[idx] = nextOrder;
    else posStore.orders.unshift(nextOrder);

    const st = String(nextOrder.status || 'open').toLowerCase();
    if (st === 'closed' || st === 'voided' || st === 'cancelled' || st === 'paid') {
      releaseDevTableAndHolds(String(nextOrder.tableId || ''), String(nextOrder.id));
    } else if (nextOrder.type === 'hall' && nextOrder.tableId && st === 'open') {
      posStore.tables = posStore.tables.map((t) =>
        t.id === nextOrder.tableId ? { ...t, status: 'occupied', activeOrderId: nextOrder.id, cleaningUntil: '' } : t
      );
      for (const dt of devTables) {
        if (dt.id === nextOrder.tableId) {
          dt.status = 'occupied';
          dt.current_order_id = nextOrder.id;
          dt.opened_at = dt.opened_at || nextOrder.openedAt || nowIso;
          dt.updated_at = nowIso;
        }
      }
      persistDevTables();
    }
    persistPosStore();
    res.json({ ok: true, success: true, order: nextOrder });
  });

  app.post('/api/pos/void', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const totalAmt = Number(req.body?.total) || 0;
    const limit = Number(posStore.settings.managerOverrideLimit) || 200;
    let approved = isPosAdmin(authUser);
    if (totalAmt >= limit && !approved) {
      approved = verifyDevManagerPassword(req.body?.managerPassword);
      if (!approved) {
        res.status(403).json({ ok: false, success: false, error: `الفويد بقيمة ${limit}ج أو أكثر يتطلب باسورد المدير.` });
        return;
      }
    }
    const entry = {
      id: `void_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      orderId: String(req.body?.orderId || ''),
      invoiceNumber: String(req.body?.invoiceNumber || ''),
      tableCode: String(req.body?.tableCode || ''),
      itemName: String(req.body?.itemName || ''),
      price: Number(req.body?.price) || 0,
      qty: Number(req.body?.qty) || 1,
      total: totalAmt,
      reason: String(req.body?.reason || 'غيره'),
      note: String(req.body?.note || ''),
      cashierUid: authUser.uid,
      cashierName: authUser.name || authUser.email,
      approvedByManager: approved,
      createdAt: new Date().toISOString(),
    };
    posStore.voidLogs.unshift(entry);
    persistPosStore();
    res.json({ ok: true, success: true, id: entry.id, approvedByManager: approved });
  });

  app.post('/api/pos/hold', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    if (req.body?.action === 'release' && req.body?.id) {
      const target = posStore.holdLogs.find((h) => h.id === req.body.id);
      if (target) target.releasedAt = new Date().toISOString();
      persistPosStore();
      res.json({ ok: true, success: true });
      return;
    }
    const entry = {
      id: `hold_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      orderId: String(req.body?.orderId || ''),
      invoiceNumber: String(req.body?.invoiceNumber || ''),
      tableCode: String(req.body?.tableCode || ''),
      itemName: String(req.body?.itemName || ''),
      durationMin: req.body?.durationMin ?? null,
      cashierUid: authUser.uid,
      cashierName: authUser.name || authUser.email,
      heldAt: new Date().toISOString(),
      releasedAt: '',
    };
    posStore.holdLogs.unshift(entry);
    persistPosStore();
    res.json({ ok: true, success: true, id: entry.id });
  });

  app.post('/api/pos/discount', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const isPercent = req.body?.type === 'percent';
    const val = Number(req.body?.value) || 0;
    const pctEq = isPercent ? val : Number(req.body?.percentEquivalent) || 0;
    const maxPct = Number(posStore.settings.maxCashierDiscountPercent) || 10;
    let approved = isPosAdmin(authUser);
    if (pctEq > maxPct && !approved) {
      approved = verifyDevManagerPassword(req.body?.managerPassword);
      if (!approved) {
        res.status(403).json({ ok: false, success: false, error: `الخصم أكثر من ${maxPct}% يتطلب باسورد المدير.` });
        return;
      }
    }
    const entry = {
      id: `disc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      orderId: String(req.body?.orderId || ''),
      invoiceNumber: String(req.body?.invoiceNumber || ''),
      type: String(req.body?.type || 'percent'),
      value: val,
      amount: Number(req.body?.amount) || 0,
      code: String(req.body?.code || ''),
      reason: String(req.body?.reason || ''),
      customerName: String(req.body?.customerName || ''),
      cashierUid: authUser.uid,
      cashierName: authUser.name || authUser.email,
      approvedByManager: approved,
      createdAt: new Date().toISOString(),
    };
    posStore.discountLogs.unshift(entry);
    persistPosStore();
    res.json({ ok: true, success: true, id: entry.id, approvedByManager: approved });
  });

  app.post('/api/pos/transfer', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const entry = {
      id: `trf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      orderId: String(req.body?.orderId || ''),
      invoiceNumber: String(req.body?.invoiceNumber || ''),
      fromTable: String(req.body?.fromTable || ''),
      toTable: String(req.body?.toTable || ''),
      cashierUid: authUser.uid,
      cashierName: authUser.name || authUser.email,
      createdAt: new Date().toISOString(),
    };
    posStore.transferLogs.unshift(entry);
    persistPosStore();
    res.json({ ok: true, success: true, id: entry.id });
  });

  app.post('/api/pos/closings', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser) {
      res.status(401).json({ ok: false, success: false, error: 'غير مصرح لك بالوصول.' });
      return;
    }
    const closing = req.body?.closing || req.body;
    const id = String(closing?.id || `cls_${Date.now()}`).trim();
    const record = {
      ...closing,
      id,
      cashierUid: closing?.cashierUid || authUser.uid,
      cashierName: closing?.cashierName || authUser.name || authUser.email,
      cashierRole: closing?.cashierRole || authUser.role,
      locked: true,
      closedAt: closing?.closedAt || new Date().toISOString(),
    };
    posStore.closings.unshift(record);
    posStore.shiftLocks[record.cashierUid] = {
      locked: true,
      lastClosingId: id,
      shiftOpenedAt: '',
    };
    persistPosStore();
    res.status(201).json({ ok: true, success: true, closing: record });
  });

  app.post('/api/pos/unlock-shift', (req, res) => {
    const authUser = authPosStaff(req);
    if (!authUser || !isPosAdmin(authUser)) {
      res.status(403).json({ ok: false, success: false, error: 'صلاحية الإدارة فقط' });
      return;
    }
    const targetUid = String(req.body?.cashierUid || '').trim();
    if (!targetUid) {
      res.status(400).json({ ok: false, success: false, error: 'معرف الكاشير مطلوب' });
      return;
    }
    posStore.shiftLocks[targetUid] = {
      locked: false,
      lastClosingId: '',
      shiftOpenedAt: new Date().toISOString(),
    };
    persistPosStore();
    res.json({ ok: true, success: true, message: 'تم فتح شيفت جديد للكاشير بنجاح' });
  });

  // ========== COMPREHENSIVE RESTAURANT SUITE (/api/suite/*) ==========
  const SUITE_STORE_FILE = '/tmp/nimr-suite-store.json';
  const todaySuiteKey = () => new Date().toISOString().slice(0, 10);
  const DEFAULT_SUITE_CFG = {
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
  const nowIso = new Date().toISOString();
  let suiteStore: any = {
    coupons: [
      { id: 'cpn_elmotam10', code: 'ELMOTAM10', type: 'percent', value: 10, maxDiscount: 150, expiresAt: '2027-12-31', maxUses: 1000, usedCount: 0, totalSaved: 0, scope: 'both', active: true, createdAt: nowIso },
      { id: 'cpn_ramadan20', code: 'RAMADAN20', type: 'fixed', value: 20, maxDiscount: 20, expiresAt: '2027-12-31', maxUses: 1000, usedCount: 0, totalSaved: 0, scope: 'both', active: true, createdAt: nowIso },
    ],
    loyaltyAccounts: [],
    loyaltyLogs: [],
    inventory: [
      { id: 'inv_chicken', name: 'صدور فراخ', unit: 'kg', qty: 18, minQty: 5, costPrice: 165, branchId: 'main', consumedQty: 0, wasteQty: 0, updatedAt: nowIso },
      { id: 'inv_beef', name: 'لحم مفروم', unit: 'kg', qty: 12, minQty: 4, costPrice: 340, branchId: 'main', consumedQty: 0, wasteQty: 0, updatedAt: nowIso },
      { id: 'inv_bread', name: 'عيش برجر / شاورما', unit: 'piece', qty: 120, minQty: 30, costPrice: 3, branchId: 'main', consumedQty: 0, wasteQty: 0, updatedAt: nowIso },
      { id: 'inv_cheese', name: 'شرائح جبنة شيدر', unit: 'piece', qty: 80, minQty: 20, costPrice: 6, branchId: 'main', consumedQty: 0, wasteQty: 0, updatedAt: nowIso },
      { id: 'inv_oil', name: 'زيت قلي', unit: 'liter', qty: 15, minQty: 5, costPrice: 78, branchId: 'main', consumedQty: 0, wasteQty: 0, updatedAt: nowIso },
    ],
    recipes: [],
    suppliers: [],
    purchaseInvoices: [],
    employees: [],
    attendance: [],
    reviews: [],
    branches: [
      { id: 'main', name: 'الفرع الرئيسي', address: 'وسط البلد', phone: '01034285561', managerName: 'خالد النمر', managerEmail: 'admin@elmotam.com', active: true, createdAt: nowIso },
    ],
    reservations: [],
    installments: [],
    backups: [],
    settings: { ...DEFAULT_SUITE_CFG },
  };
  try {
    if (fs.existsSync(SUITE_STORE_FILE)) {
      const loaded = JSON.parse(fs.readFileSync(SUITE_STORE_FILE, 'utf8'));
      suiteStore = { ...suiteStore, ...loaded, settings: { ...DEFAULT_SUITE_CFG, ...(loaded.settings || {}) } };
    }
  } catch { /* ignore */ }
  const persistSuiteStore = () => {
    try { fs.writeFileSync(SUITE_STORE_FILE, JSON.stringify(suiteStore, null, 2)); } catch { /* ignore */ }
  };

  const evalSuiteCoupon = (coupon: any, subtotal: number, scope: string) => {
    if (!coupon || !coupon.active) return { ok: false, error: 'الكود غلط او منتهي' };
    if (coupon.expiresAt && coupon.expiresAt < todaySuiteKey()) return { ok: false, error: 'الكود غلط او منتهي' };
    if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return { ok: false, error: 'الكود غلط او منتهي' };
    if (coupon.scope !== 'both' && coupon.scope !== scope) return { ok: false, error: 'هذا الكود لا ينطبق على هذا النوع من الطلبات' };
    let discount = coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : coupon.value;
    if (coupon.maxDiscount > 0) discount = Math.min(discount, coupon.maxDiscount);
    discount = Math.max(0, Math.min(subtotal, Math.round(discount * 100) / 100));
    return { ok: true, discountAmount: discount, coupon };
  };

  // Public suite endpoints
  app.get('/api/suite/public', (_req, res) => {
    res.json({
      ok: true,
      settings: {
        ...suiteStore.settings,
        restaurantName: devSettingsKv.restaurant_name || suiteStore.settings.restaurantName,
        logoUrl: devSettingsKv.logo_url !== undefined && devSettingsKv.logo_url !== '' ? devSettingsKv.logo_url : suiteStore.settings.logoUrl,
        whatsappSupport: devSettingsKv.whatsapp_number || suiteStore.settings.whatsappSupport,
        whatsappReportPhone: devSettingsKv.whatsapp_number || suiteStore.settings.whatsappReportPhone,
        instapayHandle: devSettingsKv.instapay_handle || suiteStore.settings.instapayHandle,
        vodafoneCashNumber: devSettingsKv.vodafone_cash_number || suiteStore.settings.vodafoneCashNumber,
      },
      branches: suiteStore.branches.filter((b: any) => b.active !== false),
      tables: posStore.tables.map((t: any) => ({ id: t.id, code: t.code, name: t.name, seats: t.seats, area: t.area, status: t.status })),
      bookedSlots: suiteStore.reservations
        .filter((r: any) => r.status !== 'cancelled')
        .map((r: any) => ({ date: r.date, time: r.time, tableCode: r.tableCode, branchId: r.branchId })),
      extras: (posStore.extras || [])
        .filter((e: any) => e.active !== false)
        .map((e: any) => ({ id: e.id, name: e.name, price: Number(e.price) || 0 })),
    });
  });

  app.post('/api/suite/coupons/validate', (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const subtotal = Number(req.body?.subtotal) || 0;
    const scope = req.body?.scope === 'hall' ? 'hall' : 'delivery';
    const found = suiteStore.coupons.find((c: any) => String(c.code || '').toUpperCase() === code);
    const check = evalSuiteCoupon(found, subtotal, scope);
    if (!check.ok) { res.status(400).json({ ok: false, error: check.error }); return; }
    res.json({ ok: true, coupon: check.coupon, discountAmount: check.discountAmount });
  });

  app.post('/api/suite/coupons/redeem', (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const amt = Math.max(0, Number(req.body?.discountAmount) || 0);
    const found = suiteStore.coupons.find((c: any) => String(c.code || '').toUpperCase() === code);
    if (found) { found.usedCount += 1; found.totalSaved = Math.round((found.totalSaved + amt) * 100) / 100; persistSuiteStore(); }
    res.json({ ok: true });
  });

  app.post('/api/suite/loyalty/lookup', (req, res) => {
    const phone = String(req.body?.phone || '').replace(/[^\d]/g, '');
    const acc = suiteStore.loyaltyAccounts.find((a: any) => a.phone === phone) || null;
    res.json({ ok: true, account: acc });
  });

  app.post('/api/suite/loyalty/earn', (req, res) => {
    const phone = String(req.body?.phone || '').replace(/[^\d]/g, '');
    const spent = Math.max(0, Number(req.body?.spent) || 0);
    if (!phone || spent <= 0) { res.json({ ok: true, pointsAdded: 0 }); return; }
    const pts = Math.floor((spent / 100) * (Number(suiteStore.settings.loyaltyPointsPer100) || 10));
    const ts = new Date().toISOString();
    let acc = suiteStore.loyaltyAccounts.find((a: any) => a.phone === phone);
    if (acc) {
      acc.points += pts; acc.totalSpent += spent; acc.updatedAt = ts;
      if (req.body?.name) acc.name = String(req.body.name);
      if (req.body?.birthday) acc.birthday = String(req.body.birthday);
    } else {
      acc = { phone, name: String(req.body?.name || ''), birthday: String(req.body?.birthday || ''), points: pts, totalSpent: spent, lastBirthdayYear: 0, updatedAt: ts };
      suiteStore.loyaltyAccounts.unshift(acc);
    }
    if (pts > 0) suiteStore.loyaltyLogs.unshift({ id: `lyl_${Date.now()}`, phone, type: 'earn', points: pts, amountEgp: spent, note: String(req.body?.note || 'مشتريات'), createdAt: ts });
    persistSuiteStore();
    res.json({ ok: true, pointsAdded: pts });
  });

  app.post('/api/suite/reservations', (req, res) => {
    const b = req.body || {};
    const date = String(b.date || '').trim();
    const time = String(b.time || '').trim();
    const guests = Math.max(1, Number(b.guests) || 2);
    const customerName = String(b.customerName || '').trim();
    const customerPhone = String(b.customerPhone || '').trim();
    if (!date || !time || !customerName || !customerPhone) { res.status(400).json({ ok: false, error: 'برجاء استكمال جميع البيانات المطلوبة' }); return; }
    let tableCode = String(b.tableCode || '').trim();
    if (tableCode) {
      const conflict = suiteStore.reservations.find((r: any) => r.date === date && r.time === time && r.tableCode === tableCode && r.status !== 'cancelled');
      if (conflict) { res.status(400).json({ ok: false, error: 'هذه الطاولة محجوزة في نفس الوقت' }); return; }
    } else {
      const booked = new Set(suiteStore.reservations.filter((r: any) => r.date === date && r.time === time && r.status !== 'cancelled').map((r: any) => r.tableCode));
      const pick = posStore.tables.find((t: any) => !booked.has(t.code) && Number(t.seats) >= guests) || posStore.tables.find((t: any) => !booked.has(t.code));
      tableCode = pick ? pick.code : 'T1';
    }
    const rsv = {
      id: `rsv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: `R${String(Date.now()).slice(-4)}`,
      tableId: '', tableCode, branchId: String(b.branchId || 'main'), date, time, guests,
      customerName, customerPhone, occasion: String(b.occasion || ''), status: 'pending',
      notes: String(b.notes || ''), whatsappReminded: false, createdAt: new Date().toISOString(),
    };
    suiteStore.reservations.unshift(rsv);
    persistSuiteStore();
    res.status(201).json({ ok: true, reservation: rsv });
  });

  app.post('/api/suite/reviews', (req, res) => {
    const b = req.body || {};
    const food = Math.max(1, Math.min(5, Number(b.foodRating) || 5));
    const service = Math.max(1, Math.min(5, Number(b.serviceRating) || 5));
    const speed = Math.max(1, Math.min(5, Number(b.speedRating) || 5));
    const avg = Math.round(((food + service + speed) / 3) * 10) / 10;
    const alertSent = food <= 2 || service <= 2 || speed <= 2 || avg <= 2.5;
    const rev = {
      id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderId: String(b.orderId || ''), invoiceNumber: String(b.invoiceNumber || ''),
      customerName: String(b.customerName || 'عميل'), customerPhone: String(b.customerPhone || ''),
      foodRating: food, serviceRating: service, speedRating: speed, avgRating: avg,
      note: String(b.note || ''), alertSent, branchId: String(b.branchId || 'main'), createdAt: new Date().toISOString(),
    };
    suiteStore.reviews.unshift(rev);
    persistSuiteStore();
    res.status(201).json({ ok: true, id: rev.id, avgRating: avg, alertTriggered: alertSent });
  });

  app.post('/api/suite/public-order', (req, res) => {
    const b = req.body || {};
    const type = b.type === 'hall' ? 'hall' : 'delivery';
    const rawItems = Array.isArray(b.items) ? b.items : [];
    if (rawItems.length === 0) { res.status(400).json({ ok: false, error: 'السلة فارغة' }); return; }
    const ts = new Date().toISOString();
    const tableCode = String(b.tableCode || '').trim().toUpperCase();
    const newItems = rawItems.map((it: any) => ({
      lineId: `ln_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      productId: String(it.productId || 'custom'), name: String(it.name || 'صنف'),
      price: Number(it.price) || 0, qty: Math.max(1, Number(it.qty) || 1),
      extras: Array.isArray(it.extras) ? it.extras : [], note: String(it.note || ''),
      hold: null, voided: false, billIndex: 1, sentToKitchen: true, kitchenReady: false,
    }));

    if (type === 'hall' && tableCode) {
      const existing = posStore.orders.find((o: any) => o.type === 'hall' && o.status === 'open' && String(o.tableCode || '').toUpperCase() === tableCode);
      if (existing) {
        existing.items = [...(existing.items || []), ...newItems];
        const subtotal = existing.items.filter((x: any) => !x.voided).reduce((s: number, x: any) => s + (x.price + (x.extras || []).reduce((es: number, e: any) => es + e.price * (e.qty || 1), 0)) * x.qty, 0);
        existing.subtotal = subtotal;
        existing.total = Math.max(0, subtotal - (existing.discountAmount || 0) + (existing.serviceAmount || 0) + (existing.taxAmount || 0));
        existing.updatedAt = ts;
        persistPosStore();
        res.json({ ok: true, order: existing, trackingCode: existing.invoiceNumber, etaMinutes: 20, addedToExisting: true });
        return;
      }
    }

    const day = todaySuiteKey();
    const dailySeq = posStore.orders.filter((o: any) => String(o.openedAt || '').startsWith(day)).length + 1;
    const invoiceNumber = `#${dailySeq}`;
    const subtotal = newItems.reduce((s: number, x: any) => s + (x.price + (x.extras || []).reduce((es: number, e: any) => es + e.price * (e.qty || 1), 0)) * x.qty, 0);
    let discountAmount = 0;
    let appliedDiscount: any = null;
    if (b.couponCode) {
      const found = suiteStore.coupons.find((c: any) => String(c.code || '').toUpperCase() === String(b.couponCode).trim().toUpperCase());
      const check = evalSuiteCoupon(found, subtotal, type);
      if (check.ok) {
        discountAmount = check.discountAmount || 0;
        appliedDiscount = { type: found.type, value: found.value, scope: 'order', code: found.code, amount: discountAmount, byName: 'كوبون' };
        found.usedCount += 1; found.totalSaved += discountAmount; persistSuiteStore();
      }
    }
    const total = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
    const order: any = {
      id: `ord_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      invoiceNumber, dailySeq, type, status: type === 'hall' ? 'open' : 'new',
      tableId: tableCode ? `tbl_${tableCode}` : '', tableCode, tableName: tableCode ? `طاولة ${tableCode}` : '',
      customerName: String(b.customerName || (type === 'hall' ? `عميل طاولة ${tableCode}` : 'عميل اونلاين')),
      customerPhone: String(b.customerPhone || ''), customerAddress: String(b.customerAddress || ''),
      cashierUid: type === 'hall' ? 'qr_table' : 'online_web',
      cashierName: type === 'hall' ? 'طلب QR طاولة' : 'طلب أونلاين',
      cashierRole: type === 'hall' ? 'hall_cashier' : 'delivery_cashier',
      openedAt: ts, updatedAt: ts, items: newItems, discount: appliedDiscount,
      servicePercent: 0, taxPercent: 0, subtotal, discountAmount, serviceAmount: 0, taxAmount: 0, total,
      commissionAmount: 0, netAmount: total, splitMode: 'none', splitCount: 1, paidBills: {}, payments: [], transferLogs: [],
      notes: String(b.notes || ''), source: type === 'hall' ? 'qr_table' : 'online', paymentMethodRequested: b.paymentMethod || 'cash',
    };
    posStore.orders.unshift(order);
    if (type === 'hall' && tableCode) {
      const tb = posStore.tables.find((t: any) => String(t.code || '').toUpperCase() === tableCode);
      if (tb) { tb.status = 'occupied'; tb.activeOrderId = order.id; }
    }
    persistPosStore();

    if (order.customerPhone && total > 0) {
      const cleanPh = order.customerPhone.replace(/[^\d]/g, '');
      if (cleanPh.length >= 8) {
        const pts = Math.floor((total / 100) * (Number(suiteStore.settings.loyaltyPointsPer100) || 10));
        const ex = suiteStore.loyaltyAccounts.find((a: any) => a.phone === cleanPh);
        if (ex) { ex.points += pts; ex.totalSpent += total; ex.updatedAt = ts; }
        else { suiteStore.loyaltyAccounts.unshift({ phone: cleanPh, name: order.customerName, birthday: '', points: pts, totalSpent: total, lastBirthdayYear: 0, updatedAt: ts }); }
        persistSuiteStore();
      }
    }
    res.status(201).json({ ok: true, order, trackingCode: order.invoiceNumber, etaMinutes: type === 'hall' ? 20 : 35 });
  });

  app.get('/api/suite/track/:code', (req, res) => {
    const rawCode = String(req.params.code || '').trim();
    const normCode = rawCode.startsWith('#') ? rawCode : `#${rawCode}`;
    const o = posStore.orders.find((x: any) => x.invoiceNumber === rawCode || x.invoiceNumber === normCode || x.id === rawCode);
    if (!o) { res.status(404).json({ ok: false, error: 'لم يتم العثور على هذا الطلب' }); return; }
    res.json({
      ok: true,
      order: {
        id: o.id, invoiceNumber: o.invoiceNumber, type: o.type, status: o.status, openedAt: o.openedAt, total: o.total,
        tableCode: o.tableCode, customerName: o.customerName, driverName: o.driverName || '',
        items: (o.items || []).map((x: any) => ({ name: x.name, qty: x.qty, kitchenReady: Boolean(x.kitchenReady), voided: Boolean(x.voided) })),
        etaMinutes: o.status === 'delivering' ? 15 : o.status === 'preparing' ? 25 : o.status === 'delivered' ? 0 : 35,
      },
    });
  });

  // Protected suite endpoints
  app.get('/api/suite/state', (req, res) => {
    const u = authPosStaff(req);
    if (!u) { res.status(401).json({ ok: false, error: 'غير مصرح لك بالوصول' }); return; }
    res.json({ ok: true, ...suiteStore });
  });

  app.post('/api/suite/coupons', (req, res) => {
    const u = authPosStaff(req);
    if (!isPosAdmin(u)) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase();
    if (!code) { res.status(400).json({ ok: false, error: 'كود الكوبون مطلوب' }); return; }
    const id = b.id || `cpn_${Date.now()}`;
    const idx = suiteStore.coupons.findIndex((c: any) => c.id === id);
    const rec = { id, code, type: b.type === 'fixed' ? 'fixed' : 'percent', value: Number(b.value) || 0, maxDiscount: Number(b.maxDiscount) || 0, expiresAt: String(b.expiresAt || ''), maxUses: Number(b.maxUses) || 100, usedCount: idx >= 0 ? suiteStore.coupons[idx].usedCount : 0, totalSaved: idx >= 0 ? suiteStore.coupons[idx].totalSaved : 0, scope: b.scope || 'both', active: b.active !== false, createdAt: idx >= 0 ? suiteStore.coupons[idx].createdAt : new Date().toISOString() };
    if (idx >= 0) suiteStore.coupons[idx] = rec; else suiteStore.coupons.unshift(rec);
    persistSuiteStore();
    res.json({ ok: true, id });
  });

  app.delete('/api/suite/coupons/:id', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    suiteStore.coupons = suiteStore.coupons.filter((c: any) => c.id !== req.params.id);
    persistSuiteStore();
    res.json({ ok: true });
  });

  app.post('/api/suite/loyalty/redeem', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const phone = String(req.body?.phone || '').replace(/[^\d]/g, '');
    const points = Math.max(0, Math.floor(Number(req.body?.points) || 0));
    const acc = suiteStore.loyaltyAccounts.find((a: any) => a.phone === phone);
    if (!acc || acc.points < points || points < 100) { res.status(400).json({ ok: false, error: 'رصيد النقاط غير كافٍ (الحد الأدنى 100 نقطة)' }); return; }
    const discountAmount = Math.round(((points / 100) * (Number(suiteStore.settings.loyaltyValuePer100Pts) || 50)) * 100) / 100;
    acc.points -= points;
    acc.updatedAt = new Date().toISOString();
    suiteStore.loyaltyLogs.unshift({ id: `lyl_${Date.now()}`, phone, type: 'redeem', points: -points, amountEgp: discountAmount, note: String(req.body?.note || 'استبدال نقاط'), createdAt: acc.updatedAt });
    persistSuiteStore();
    res.json({ ok: true, discountAmount, remainingPoints: acc.points });
  });

  app.post('/api/suite/loyalty/birthday-bonus', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const phone = String(req.body?.phone || '').replace(/[^\d]/g, '');
    const yr = new Date().getFullYear();
    const acc = suiteStore.loyaltyAccounts.find((a: any) => a.phone === phone);
    if (!acc) { res.status(404).json({ ok: false, error: 'العميل غير موجود' }); return; }
    if (acc.lastBirthdayYear === yr) { res.status(400).json({ ok: false, error: 'تم منح هدية عيد الميلاد هذا العام بالفعل' }); return; }
    acc.points += 100; acc.lastBirthdayYear = yr; acc.updatedAt = new Date().toISOString();
    suiteStore.loyaltyLogs.unshift({ id: `lyl_${Date.now()}`, phone, type: 'birthday', points: 100, amountEgp: 0, note: 'هدية عيد ميلاد', createdAt: acc.updatedAt });
    persistSuiteStore();
    res.json({ ok: true, bonusPoints: 100, message: 'كل سنة وانت طيب! تم إضافة 100 نقطة هدية لرصيدك 🎉' });
  });

  app.post('/api/suite/inventory', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const b = req.body || {};
    const id = b.id || `inv_${Date.now()}`;
    const idx = suiteStore.inventory.findIndex((i: any) => i.id === id);
    const rec = { id, name: String(b.name || 'خامة'), unit: b.unit || 'kg', qty: Number(b.qty) || 0, minQty: Number(b.minQty) || 5, costPrice: Number(b.costPrice) || 0, branchId: String(b.branchId || 'main'), consumedQty: idx >= 0 ? suiteStore.inventory[idx].consumedQty : 0, wasteQty: idx >= 0 ? suiteStore.inventory[idx].wasteQty : 0, updatedAt: new Date().toISOString() };
    if (idx >= 0) suiteStore.inventory[idx] = rec; else suiteStore.inventory.unshift(rec);
    persistSuiteStore();
    res.json({ ok: true, id });
  });

  app.delete('/api/suite/inventory/:id', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    suiteStore.inventory = suiteStore.inventory.filter((i: any) => i.id !== req.params.id);
    persistSuiteStore();
    res.json({ ok: true });
  });

  app.post('/api/suite/inventory/waste', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const w = Math.max(0, Number(req.body?.wasteQty) || 0);
    const it = suiteStore.inventory.find((i: any) => i.id === req.body?.id);
    if (it) { it.qty = Math.max(0, it.qty - w); it.wasteQty += w; it.updatedAt = new Date().toISOString(); persistSuiteStore(); }
    res.json({ ok: true });
  });

  app.post('/api/suite/inventory/consume', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    for (const it of items) {
      const rec = suiteStore.recipes.find((r: any) => r.productId === it.productId);
      if (!rec) continue;
      for (const ing of rec.ingredients || []) {
        const inv = suiteStore.inventory.find((x: any) => x.id === ing.inventoryId);
        const used = (Number(ing.qty) || 0) * (Number(it.qty) || 1);
        if (inv && used > 0) { inv.qty = Math.max(0, inv.qty - used); inv.consumedQty += used; inv.updatedAt = new Date().toISOString(); }
      }
    }
    persistSuiteStore();
    res.json({ ok: true });
  });

  app.post('/api/suite/recipes', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const b = req.body || {};
    const idx = suiteStore.recipes.findIndex((r: any) => r.productId === b.productId);
    const rec = { productId: String(b.productId || ''), productName: String(b.productName || ''), ingredients: Array.isArray(b.ingredients) ? b.ingredients : [], updatedAt: new Date().toISOString() };
    if (idx >= 0) suiteStore.recipes[idx] = rec; else suiteStore.recipes.unshift(rec);
    persistSuiteStore();
    res.json({ ok: true });
  });

  app.post('/api/suite/suppliers', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const b = req.body || {};
    const id = b.id || `sup_${Date.now()}`;
    const idx = suiteStore.suppliers.findIndex((s: any) => s.id === id);
    const rec = { id, name: String(b.name || 'مورد'), phone: String(b.phone || ''), materials: String(b.materials || ''), totalDue: Number(b.totalDue) || 0, createdAt: idx >= 0 ? suiteStore.suppliers[idx].createdAt : new Date().toISOString() };
    if (idx >= 0) suiteStore.suppliers[idx] = rec; else suiteStore.suppliers.unshift(rec);
    persistSuiteStore();
    res.json({ ok: true, id });
  });

  app.post('/api/suite/purchases', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const b = req.body || {};
    const items = Array.isArray(b.items) ? b.items : [];
    const total = items.reduce((s: number, x: any) => s + (Number(x.qty) || 0) * (Number(x.unitCost) || 0), 0);
    const paid = Math.max(0, Number(b.paid) || 0);
    const sup = suiteStore.suppliers.find((s: any) => s.id === b.supplierId);
    const inv = { id: `pur_${Date.now()}`, supplierId: String(b.supplierId || ''), supplierName: sup?.name || '', items, total, paid, date: String(b.date || todaySuiteKey()), notes: String(b.notes || ''), createdAt: new Date().toISOString() };
    suiteStore.purchaseInvoices.unshift(inv);
    for (const it of items) {
      const stock = suiteStore.inventory.find((x: any) => x.id === it.inventoryId);
      if (stock && Number(it.qty) > 0) { stock.qty += Number(it.qty); stock.costPrice = Number(it.unitCost) || stock.costPrice; stock.updatedAt = new Date().toISOString(); }
    }
    if (sup && total > paid) sup.totalDue += total - paid;
    persistSuiteStore();
    res.json({ ok: true, id: inv.id, total });
  });

  app.post('/api/suite/employees', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const b = req.body || {};
    const id = b.id || `emp_${Date.now()}`;
    const idx = suiteStore.employees.findIndex((e: any) => e.id === id);
    const rec = { id, name: String(b.name || 'موظف'), role: String(b.role || 'كاشير'), phone: String(b.phone || ''), monthlySalary: Number(b.monthlySalary) || 0, hireDate: String(b.hireDate || todaySuiteKey()), shiftStart: String(b.shiftStart || '10:00'), branchId: String(b.branchId || 'main'), active: b.active !== false, createdAt: idx >= 0 ? suiteStore.employees[idx].createdAt : new Date().toISOString() };
    if (idx >= 0) suiteStore.employees[idx] = rec; else suiteStore.employees.unshift(rec);
    persistSuiteStore();
    res.json({ ok: true, id });
  });

  app.delete('/api/suite/employees/:id', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    suiteStore.employees = suiteStore.employees.filter((e: any) => e.id !== req.params.id);
    persistSuiteStore();
    res.json({ ok: true });
  });

  app.post('/api/suite/attendance/clock', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const emp = suiteStore.employees.find((e: any) => e.id === req.body?.employeeId);
    if (!emp) { res.status(404).json({ ok: false, error: 'الموظف غير موجود' }); return; }
    const day = todaySuiteKey();
    const nowDate = new Date();
    const existing = suiteStore.attendance.find((a: any) => a.employeeId === emp.id && a.date === day);
    if (req.body?.action === 'in') {
      const [sh, sm] = String(emp.shiftStart || '10:00').split(':').map((n: string) => Number(n) || 0);
      const late = Math.max(0, (nowDate.getHours() * 60 + nowDate.getMinutes()) - (sh * 60 + sm));
      const status = late > 15 ? 'late' : 'present';
      if (existing) { existing.clockIn = nowDate.toISOString(); existing.lateMinutes = late; existing.status = status; }
      else suiteStore.attendance.unshift({ id: `att_${Date.now()}`, employeeId: emp.id, employeeName: emp.name, date: day, clockIn: nowDate.toISOString(), clockOut: '', lateMinutes: late, hoursWorked: 0, status, overtimeEgp: 0, deductionEgp: 0, notes: '' });
      persistSuiteStore();
      res.json({ ok: true, lateMinutes: late, status });
    } else {
      if (!existing || !existing.clockIn) { res.status(400).json({ ok: false, error: 'لم يتم تسجيل دخول اليوم بعد' }); return; }
      const hrs = Math.max(0, Math.round(((nowDate.getTime() - new Date(existing.clockIn).getTime()) / 3600000) * 100) / 100);
      existing.clockOut = nowDate.toISOString(); existing.hoursWorked = hrs;
      existing.overtimeEgp = Number(req.body?.overtimeEgp) || existing.overtimeEgp || 0;
      existing.deductionEgp = Number(req.body?.deductionEgp) || existing.deductionEgp || 0;
      persistSuiteStore();
      res.json({ ok: true, hoursWorked: hrs });
    }
  });

  app.post('/api/suite/branches', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const b = req.body || {};
    const id = b.id || `br_${Date.now()}`;
    const idx = suiteStore.branches.findIndex((x: any) => x.id === id);
    const rec = { id, name: String(b.name || 'فرع جديد'), address: String(b.address || ''), phone: String(b.phone || ''), managerName: String(b.managerName || ''), managerEmail: String(b.managerEmail || ''), active: b.active !== false, createdAt: idx >= 0 ? suiteStore.branches[idx].createdAt : new Date().toISOString() };
    if (idx >= 0) suiteStore.branches[idx] = rec; else suiteStore.branches.push(rec);
    persistSuiteStore();
    res.json({ ok: true, id });
  });

  app.delete('/api/suite/branches/:id', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    suiteStore.branches = suiteStore.branches.filter((x: any) => x.id !== req.params.id);
    persistSuiteStore();
    res.json({ ok: true });
  });

  app.post('/api/suite/reservations/status', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const r = suiteStore.reservations.find((x: any) => x.id === req.body?.id);
    if (r) {
      if (['pending', 'confirmed', 'arrived', 'cancelled'].includes(req.body?.status)) r.status = req.body.status;
      if (req.body?.whatsappReminded === true) r.whatsappReminded = true;
      persistSuiteStore();
    }
    res.json({ ok: true });
  });

  app.post('/api/suite/installments', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const b = req.body || {};
    const total = Number(b.total) || 0;
    const paidToday = Number(b.paidToday) || Math.round(total / 2);
    const dueLater = Math.max(0, total - paidToday);
    const dueDate = b.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const inst = { id: `inst_${Date.now()}`, orderId: String(b.orderId || ''), invoiceNumber: String(b.invoiceNumber || ''), customerName: String(b.customerName || 'عميل'), customerPhone: String(b.customerPhone || ''), total, paidToday, dueLater, dueDate, status: 'pending', createdAt: new Date().toISOString() };
    suiteStore.installments.unshift(inst);
    persistSuiteStore();
    res.json({ ok: true, id: inst.id, dueLater, dueDate });
  });

  app.post('/api/suite/installments/pay', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const inst = suiteStore.installments.find((x: any) => x.id === req.body?.id);
    if (inst) { inst.status = 'paid'; persistSuiteStore(); }
    res.json({ ok: true });
  });

  app.post('/api/suite/settings', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const b = req.body || {};
    suiteStore.settings = { ...suiteStore.settings, ...b };
    persistSuiteStore();
    if (b.restaurantName !== undefined) devSettingsKv.restaurant_name = String(b.restaurantName || '').trim();
    if (b.logoUrl !== undefined) devSettingsKv.logo_url = String(b.logoUrl || '').trim();
    if (b.whatsappReportPhone !== undefined) devSettingsKv.whatsapp_number = String(b.whatsappReportPhone || '').trim();
    if (b.instapayHandle !== undefined) devSettingsKv.instapay_handle = String(b.instapayHandle || '').trim();
    if (b.vodafoneCashNumber !== undefined) devSettingsKv.vodafone_cash_number = String(b.vodafoneCashNumber || '').trim();
    applySettingsKvToDev(devSettingsKv);
    persistSettingsKv();
    res.json({ ok: true, settings: suiteStore.settings });
  });

  app.post('/api/suite/backups/run', (req, res) => {
    if (!isPosAdmin(authPosStaff(req))) { res.status(403).json({ ok: false, error: 'صلاحية إدارة فقط' }); return; }
    const snap = {
      id: `bkp_${Date.now()}`, kind: 'manual',
      summary: { ordersCount: posStore.orders.length, couponsCount: suiteStore.coupons.length, inventoryCount: suiteStore.inventory.length, employeesCount: suiteStore.employees.length, reviewsCount: suiteStore.reviews.length },
      createdAt: new Date().toISOString(),
    };
    suiteStore.backups.unshift(snap);
    suiteStore.settings.lastBackupDate = todaySuiteKey();
    persistSuiteStore();
    res.json({ ok: true, backup: snap });
  });

  app.post('/api/suite/reports/whatsapp-daily', (req, res) => {
    if (!authPosStaff(req)) { res.status(401).json({ ok: false, error: 'غير مصرح' }); return; }
    const day = todaySuiteKey();
    const todayOrders = posStore.orders.filter((o: any) => String(o.openedAt || '').startsWith(day));
    let totalSales = 0, hallCount = 0, deliveryCount = 0, voidsTotal = 0, voidsItems = 0, discountsTotal = 0;
    const itemCounts = new Map<string, number>();
    const cashierSales = new Map<string, number>();
    for (const o of todayOrders) {
      if (o.status !== 'voided') {
        totalSales += Number(o.total) || 0;
        if (o.type === 'hall') hallCount++; else deliveryCount++;
        discountsTotal += Number(o.discountAmount) || 0;
        if (o.cashierName) cashierSales.set(o.cashierName, (cashierSales.get(o.cashierName) || 0) + (Number(o.total) || 0));
      }
      for (const it of o.items || []) {
        if (it.voided) { voidsItems += Number(it.qty) || 1; voidsTotal += (Number(it.price) || 0) * (Number(it.qty) || 1); }
        else itemCounts.set(it.name, (itemCounts.get(it.name) || 0) + (Number(it.qty) || 1));
      }
    }
    const topItem = [...itemCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    const topCashier = [...cashierSales.entries()].sort((a, b) => b[1] - a[1])[0];
    const liveName = devSettingsKv.restaurant_name || suiteStore.settings.restaurantName || 'المطعم';
    const livePhone = devSettingsKv.whatsapp_number || suiteStore.settings.whatsappReportPhone || '01034285561';
    const text = [
      `تقرير اليوم - ${liveName}:`,
      `مبيعات اليوم: ${Math.round(totalSales)}ج`,
      `عدد الاوردرات: ${hallCount + deliveryCount} (صالة ${hallCount} + دليفري ${deliveryCount})`,
      `احسن صنف: ${topItem ? `${topItem[0]} (${topItem[1]} قطعة)` : 'لا يوجد بعد'}`,
      `اجمالي الفويد: ${Math.round(voidsTotal)}ج (${voidsItems} اصناف)`,
      `اجمالي الخصومات: ${Math.round(discountsTotal)}ج`,
      `اكتر كاشير مبيعا: ${topCashier ? topCashier[0] : 'لا يوجد بعد'}`,
    ].join('\n');
    res.json({ ok: true, text, phone: livePhone, stats: { totalSales, hallCount, deliveryCount, voidsTotal, voidsItems, discountsTotal } });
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
