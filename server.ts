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
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_MENU_IMAGE_BYTES = 5 * 1024 * 1024;
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_IMAGE_TYPES = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
]);

interface DevUserRecord {
  id: string;
  email: string;
  password_hash?: string;
  password_salt?: string;
  name: string;
  role: string;
  provider: string;
  avatar_url?: string | null;
  created_at: string;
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
  updated_at: string;
}

interface DevOrderRecord {
  id: string;
  code: string;
  customer_uid: string;
  customer_name: string;
  phone: string;
  written_address: string;
  branch_id: string;
  items_json: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: string;
  status: string;
  created_at: string;
  updated_at: string;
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

function hashPassword(password: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
}

function createSaltedPasswordHash(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${hashPassword(password, salt)}`;
}

function verifySaltedPasswordHash(password: string, storedValue?: string): boolean {
  if (!storedValue || !storedValue.includes(':')) return false;
  const [salt, expected] = storedValue.split(':');
  if (!salt || !expected) return false;
  return constantTimeEqual(hashPassword(password, salt), expected);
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

function verifyJwt(token: string, secret: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const unsigned = `${headerB64}.${payloadB64}`;
  const expectedSig = toBase64Url(crypto.createHmac('sha256', secret).update(unsigned).digest());
  if (!constantTimeEqual(sigB64, expectedSig)) return null;
  try {
    const decoded = JSON.parse(fromBase64Url(payloadB64).toString('utf8')) as Record<string, unknown>;
    if (typeof decoded.exp === 'number' && decoded.exp < Math.floor(Date.now() / 1000)) {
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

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
    updated_at: new Date().toISOString(),
  };

  const devUsers = new Map<string, DevUserRecord>();
  const devAdmins = new Map<string, DevAdminRecord>();
  const devOrders: DevOrderRecord[] = [];
  const devImages = new Map<string, { contentType: string; buffer: Buffer }>();

  // Seed default admin in dev store strictly from environment variables (never hardcoded password)
  const initialAdminEmail = (process.env.ADMIN_EMAIL || 'admin@alnimr.com').trim().toLowerCase();
  const initialAdminToken = process.env.ADMIN_API_TOKEN?.trim() || '';
  if (initialAdminToken) {
    devAdmins.set('admin1', {
      id: 'admin1',
      email: initialAdminEmail,
      password_hash: createSaltedPasswordHash(initialAdminToken),
      created_at: Date.now(),
    });
  }

  const authenticate = (req: express.Request) => {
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
        name: 'Admin',
        role: 'admin',
        provider: 'token',
      };
    }
    const payload = verifyJwt(token, jwtSecret);
    if (!payload || !payload.uid) return null;
    return {
      uid: String(payload.uid),
      email: String(payload.email || ''),
      name: String(payload.name || ''),
      role: String(payload.role || 'customer'),
      provider: String(payload.provider || 'email'),
    };
  };

  const isAdminAuth = (req: express.Request) => {
    const user = authenticate(req);
    return Boolean(user && user.role === 'admin');
  };

  const clients = new Map<WebSocket, ClientMeta>();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, connectedClients: clients.size });
  });

  // Dynamic Manifest Endpoint (Never statically cached)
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
        { src: `/api/branding/icon-192?v=${ver}`, sizes: '192x192', type: 'image/png' },
        { src: `/api/branding/icon-512?v=${ver}`, sizes: '512x512', type: 'image/png' },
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

  app.get('/api/images/:key', (req, res) => {
    const key = req.params.key;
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
  });

  app.post('/api/images', async (req, res) => {
    if (!isAdminAuth(req)) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
      return;
    }
    const reqContentType = (req.headers['content-type'] || '').toLowerCase();
    let buffer: Buffer;
    let contentType: string;
    let ext: string;

    if (reqContentType.includes('multipart/form-data')) {
      try {
        const webReq = await readWebRequest(req);
        const form = await webReq.formData();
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
          error: 'حجم الصورة يجب ألا يتجاوز 5MB.',
        });
        return;
      }
      buffer = buf;
      ext = foundExt;
    }

    const key = `img-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
    devImages.set(key, { contentType, buffer });
    res.status(201).json({ ok: true, success: true, key, url: `/api/images/${key}` });
  });

  app.delete('/api/images/:key', (req, res) => {
    if (!isAdminAuth(req)) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
      return;
    }
    const key = req.params.key;
    if (!SAFE_KEY_PATTERN.test(key)) {
      res.status(400).json({ ok: false, success: false, error: 'Invalid image key' });
      return;
    }
    devImages.delete(key);
    res.json({ ok: true, success: true, deleted: key });
  });

  app.get('/api/settings/public', (_req, res) => {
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
      updated_at: devSettings.updated_at,
    });
  });

  app.post('/api/admin/branding', async (req, res) => {
    if (!isAdminAuth(req)) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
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
            devSettings.logo_url = `/api/images/${newLogoKey}`;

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
            error: 'صورة الشعار يجب أن تكون PNG/JPG/WEBP وبحد أقصى 2MB.',
          });
          return;
        }
        const ts = Date.now();
        if (parsedLogo) {
          const key = `logo-${ts}.${parsedLogo.ext}`;
          devImages.set(key, { contentType: parsedLogo.contentType, buffer: parsedLogo.buffer });
          if (devSettings.logo_key && devSettings.logo_key !== key) keysToDelete.push(devSettings.logo_key);
          devSettings.logo_key = key;
          devSettings.logo_url = `/api/images/${key}`;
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
    if (!isAdminAuth(req)) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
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
    if (!isAdminAuth(req)) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const adminRec = devAdmins.get('admin1');
    res.json({
      ok: true,
      email: adminRec?.email || initialAdminEmail,
    });
  });

  app.post('/api/admin/change-credentials', (req, res) => {
    if (!isAdminAuth(req)) {
      res.status(401).json({ ok: false, success: false, error: 'Unauthorized' });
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
    const configuredToken = process.env.ADMIN_API_TOKEN?.trim() || '';
    const tokenMatches = Boolean(configuredToken && constantTimeEqual(currentPassword, configuredToken));
    const hashMatches = Boolean(
      existingAdmin && verifySaltedPasswordHash(currentPassword, existingAdmin.password_hash)
    );

    if (!tokenMatches && !hashMatches) {
      res.status(401).json({ ok: false, success: false, error: 'كلمة السر الحالية غير صحيحة.' });
      return;
    }

    devAdmins.set('admin1', {
      id: 'admin1',
      email: newEmail,
      password_hash: createSaltedPasswordHash(newPassword),
      created_at: existingAdmin?.created_at || Date.now(),
    });

    res.json({
      ok: true,
      success: true,
      email: newEmail,
      message: 'تم تغيير بيانات الإدارة، سجل دخولك من جديد',
    });
  });

  app.post('/api/admin/settings', (req, res) => {
    if (!isAdminAuth(req)) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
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
    devSettings.branding_version += 1;
    devSettings.updated_at = new Date().toISOString();
    res.json({
      ok: true,
      welcome_message: devSettings.welcome_message,
      branding_version: devSettings.branding_version,
      updatedAt: devSettings.updated_at,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim() || email.split('@')[0] || 'عميل';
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
    const salt = crypto.randomBytes(16).toString('hex');
    const id = `usr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const userRec: DevUserRecord = {
      id,
      email,
      password_hash: hashPassword(password, salt),
      password_salt: salt,
      name,
      role: 'customer',
      provider: 'email',
      created_at: new Date().toISOString(),
    };
    devUsers.set(email, userRec);
    const token = signJwt({ uid: id, email, name, role: 'customer', provider: 'email' }, jwtSecret);
    res.status(201).json({
      ok: true,
      token,
      user: { uid: id, email, name, role: 'customer', provider: 'email' },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ ok: false, error: 'البريد الإلكتروني وكلمة المرور مطلوبان.' });
      return;
    }

    const adminRec = devAdmins.get('admin1');
    if (adminRec && adminRec.email === email) {
      if (!verifySaltedPasswordHash(password, adminRec.password_hash)) {
        res.status(401).json({ ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
        return;
      }
      const userObj = {
        uid: adminRec.id,
        email: adminRec.email,
        name: 'الإدارة',
        role: 'admin',
        provider: 'email',
      };
      const token = signJwt(userObj, jwtSecret);
      res.json({ ok: true, token, user: userObj });
      return;
    }

    const row = devUsers.get(email);
    if (!row || !row.password_hash || !row.password_salt) {
      res.status(401).json({ ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
      return;
    }
    const computed = hashPassword(password, row.password_salt);
    if (!constantTimeEqual(computed, row.password_hash)) {
      res.status(401).json({ ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
      return;
    }
    const userObj = {
      uid: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      provider: row.provider,
    };
    const token = signJwt(userObj, jwtSecret);
    res.json({ ok: true, token, user: userObj });
  });

  app.post('/api/auth/guest', (_req, res) => {
    const guestUid = `guest_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const token = signJwt(
      { uid: guestUid, email: '', name: 'ضيف', role: 'guest', provider: 'guest' },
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
    res.json({ ok: true, user });
  });

  app.get('/api/auth/google', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
    const isCheck = req.query.check === '1';

    if (!clientId || !clientSecret) {
      if (isCheck || (req.headers.accept || '').includes('application/json')) {
        res.status(503).json({
          ok: false,
          configured: false,
          error: 'التسجيل بجوجل هيشتغل بعد إضافة مفاتيح جوجل من الإعدادات',
        });
        return;
      }
      res.redirect('/?google_auth=not_configured');
      return;
    }

    if (isCheck) {
      res.json({ ok: true, configured: true, url: '/api/auth/google' });
      return;
    }

    const origin = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
    const state = signJwt({ nonce: crypto.randomUUID(), purpose: 'google_oauth' }, jwtSecret, 600);
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', `${origin}/api/auth/google/callback`);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('prompt', 'select_account');
    res.redirect(authUrl.toString());
  });

  app.get('/api/auth/google/callback', async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';

    if (!code || !state || !clientId || !clientSecret) {
      res.redirect('/?google_auth=failed');
      return;
    }
    const verified = verifyJwt(state, jwtSecret);
    if (!verified || verified.purpose !== 'google_oauth') {
      res.redirect('/?google_auth=invalid_state');
      return;
    }
    const origin = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: `${origin}/api/auth/google/callback`,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) {
        res.redirect('/?google_auth=token_error');
        return;
      }
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      if (!profileRes.ok) {
        res.redirect('/?google_auth=profile_error');
        return;
      }
      const profile = (await profileRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };
      const email = String(profile.email || '').trim().toLowerCase();
      if (!email) {
        res.redirect('/?google_auth=no_email');
        return;
      }
      const existing = devUsers.get(email);
      const name = String(profile.name || email.split('@')[0]).trim();
      const uid = existing ? existing.id : `usr_g_${crypto.randomBytes(4).toString('hex')}`;
      const role = existing ? existing.role : 'customer';
      devUsers.set(email, {
        ...(existing || { id: uid, email, created_at: new Date().toISOString() }),
        name,
        role,
        provider: 'google',
        avatar_url: profile.picture || null,
      });
      const sessionToken = signJwt(
        { uid, email, name, role, provider: 'google', avatarUrl: profile.picture || null },
        jwtSecret
      );
      res.redirect(`/?token=${encodeURIComponent(sessionToken)}`);
    } catch {
      res.redirect('/?google_auth=failed');
    }
  });

  // Protected Orders Routes
  app.post('/api/orders', (req, res) => {
    const authUser = authenticate(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const body = req.body || {};
    const customerName = String(body.customerName || '').trim();
    const phone = String(body.phone || '').trim();
    const writtenAddress = String(body.writtenAddress || '').trim();
    const branchId = String(body.branchId || '').trim();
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
      !Number.isFinite(total) ||
      total <= 0
    ) {
      res.status(400).json({ ok: false, error: 'Missing or invalid order fields' });
      return;
    }

    const id = `ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const code = String(body.code || `NM-${Math.floor(1000 + Math.random() * 9000)}`);
    const now = new Date().toISOString();
    devOrders.unshift({
      id,
      code,
      customer_uid: authUser.uid,
      customer_name: customerName,
      phone,
      written_address: writtenAddress,
      branch_id: branchId,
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
    if (authUser.role === 'admin' || authUser.role === 'cashier') {
      res.json({ ok: true, orders: devOrders.slice(0, 200) });
      return;
    }
    res.json({
      ok: true,
      orders: devOrders.filter((o) => o.customer_uid === authUser.uid).slice(0, 100),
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
