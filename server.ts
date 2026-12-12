import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_WELCOME_MESSAGE = 'أهلا بيك في مطعم النمر';
const DEFAULT_NAME_AR = 'مطعم النمر';
const DEFAULT_NAME_EN = 'Al-Nimr Restaurant';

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

interface DevSettingsRecord {
  restaurant_name: string;
  restaurant_name_en: string;
  logo_url: string | null;
  logo_bytes?: string | null; // base64
  icon_192_bytes?: string | null; // base64
  icon_512_bytes?: string | null; // base64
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

function parseDataUrl(dataUrl?: string): { contentType: string; base64: string } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  return { contentType: match[1].toLowerCase(), base64: match[2] };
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
    logo_url: null,
    logo_bytes: null,
    icon_192_bytes: null,
    icon_512_bytes: null,
    welcome_message: DEFAULT_WELCOME_MESSAGE,
    branding_version: 1,
    hotline: '12554',
    whatsapp_number: '+201012345678',
    address: '',
    updated_at: new Date().toISOString(),
  };

  const devUsers = new Map<string, DevUserRecord>();
  const devOrders: DevOrderRecord[] = [];
  const devImages = new Map<string, { contentType: string; buffer: Buffer }>();

  // Seed default owner account in dev store
  const adminSalt = crypto.randomBytes(16).toString('hex');
  devUsers.set('admin@elmotam.com', {
    id: 'usr_admin_owner',
    email: 'admin@elmotam.com',
    password_hash: hashPassword('Elmotam@2026', adminSalt),
    password_salt: adminSalt,
    name: 'الإدارة — مطعم النمر',
    role: 'admin',
    provider: 'email',
    created_at: new Date().toISOString(),
  });

  const authenticate = (req: express.Request) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;
    const configuredToken = process.env.ADMIN_API_TOKEN?.trim() || '';
    if (configuredToken && constantTimeEqual(token, configuredToken)) {
      return { uid: 'usr_admin_token', email: 'admin@elmotam.com', name: 'Admin', role: 'admin', provider: 'token' };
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
        { src: '/api/branding/icon-192', sizes: '192x192', type: 'image/png' },
        { src: '/api/branding/icon-512', sizes: '512x512', type: 'image/png' },
      ],
    });
  });

  const serveIcon = (size: 192 | 512, res: express.Response) => {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const b64 =
      (size === 192 ? devSettings.icon_192_bytes : devSettings.icon_512_bytes) ||
      devSettings.logo_bytes;
    if (b64) {
      res.send(Buffer.from(b64, 'base64'));
      return;
    }

    const publicFile = path.resolve(
      __dirname,
      'public',
      size === 192 ? 'pwa-192x192.png' : 'pwa-512x512.png'
    );
    if (fs.existsSync(publicFile)) {
      res.sendFile(publicFile);
      return;
    }
    res.status(404).end();
  };

  app.get('/api/branding/icon-192', (_req, res) => serveIcon(192, res));
  app.get('/api/branding/icon-512', (_req, res) => serveIcon(512, res));

  app.get('/api/images/:key', (req, res) => {
    const key = req.params.key;
    const item = devImages.get(key);
    if (!item) {
      res.status(404).json({ ok: false, error: 'Image not found' });
      return;
    }
    res.setHeader('Content-Type', item.contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(item.buffer);
  });

  app.get('/api/settings/public', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.json({
      ok: true,
      welcome_message: devSettings.welcome_message || DEFAULT_WELCOME_MESSAGE,
      restaurant_name: devSettings.restaurant_name || DEFAULT_NAME_AR,
      restaurant_name_en: devSettings.restaurant_name_en || DEFAULT_NAME_EN,
      logo_url: devSettings.logo_url,
      branding_version: devSettings.branding_version,
    });
  });

  app.post('/api/admin/branding', (req, res) => {
    if (!isAdminAuth(req)) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const body = req.body || {};
    if (body.restaurantName) devSettings.restaurant_name = String(body.restaurantName).trim();
    if (body.restaurantNameEn) devSettings.restaurant_name_en = String(body.restaurantNameEn).trim();

    if (body.restoreDefault) {
      devSettings.logo_url = null;
      devSettings.logo_bytes = null;
      devSettings.icon_192_bytes = null;
      devSettings.icon_512_bytes = null;
    } else {
      const parsedLogo = parseDataUrl(body.logoDataUrl);
      if (parsedLogo) {
        const key = `brand_logo_${Date.now()}.png`;
        devImages.set(key, {
          contentType: parsedLogo.contentType,
          buffer: Buffer.from(parsedLogo.base64, 'base64'),
        });
        devSettings.logo_bytes = parsedLogo.base64;
        devSettings.logo_url = `/api/images/${key}`;
      }
      const parsed192 = parseDataUrl(body.icon192DataUrl);
      if (parsed192) devSettings.icon_192_bytes = parsed192.base64;
      const parsed512 = parseDataUrl(body.icon512DataUrl);
      if (parsed512) devSettings.icon_512_bytes = parsed512.base64;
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
    devSettings.updated_at = new Date().toISOString();
    res.json({ ok: true, welcome_message: devSettings.welcome_message, updatedAt: devSettings.updated_at });
  });

  app.post('/api/auth/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim() || email.split('@')[0] || 'عميل';
    if (!email || !email.includes('@') || !email.includes('.')) {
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
