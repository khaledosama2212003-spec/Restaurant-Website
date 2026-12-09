const ALLOWED_IMAGE_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9._-]{1,120}$/;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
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

function isAuthorizedAdmin(request, env) {
  const configuredToken = typeof env.ADMIN_API_TOKEN === 'string' ? env.ADMIN_API_TOKEN.trim() : '';
  if (!configuredToken) return false;
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7).trim();
  if (!provided) return false;
  return constantTimeEqual(provided, configuredToken);
}

async function ensureSchema(db) {
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        restaurant_name TEXT NOT NULL DEFAULT 'مطعم النمر',
        restaurant_name_en TEXT NOT NULL DEFAULT 'Al-Nimr Restaurant',
        logo_url TEXT,
        hotline TEXT NOT NULL DEFAULT '12554',
        whatsapp_number TEXT NOT NULL DEFAULT '+201000000000',
        address TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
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
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      // 1. Health Check
      if ((pathname === '/api/' || pathname === '/api/health') && request.method === 'GET') {
        return jsonResponse({
          ok: true,
          db: Boolean(env.DB),
          r2: Boolean(env.IMAGES),
        });
      }

      // 2. Public R2 Image Serve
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

      // 3. Admin R2 Image Upload
      if (pathname === '/api/images' && request.method === 'POST') {
        if (!isAuthorizedAdmin(request, env)) {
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

      // 4. Public Menu & Public Settings Read (No PII or Admin Secrets)
      if (pathname === '/api/menu' && request.method === 'GET') {
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }
        await ensureSchema(env.DB);
        const settingsRow = await env.DB.prepare(
          'SELECT restaurant_name, restaurant_name_en, logo_url, hotline, whatsapp_number, address, updated_at FROM settings WHERE id = 1'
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

      // 5. Admin Settings Update
      if (pathname === '/api/settings' && request.method === 'PUT') {
        if (!isAuthorizedAdmin(request, env)) {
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
        const restaurantNameEn = String(body.restaurantNameEn || '').trim() || 'Al-Nimr Restaurant';
        const logoUrl = body.logoUrl ? String(body.logoUrl).trim() : null;
        const hotline = String(body.hotline || '12554').trim();
        const whatsapp = String(body.whatsappNumber || '').trim();
        const address = String(body.address || '').trim();

        if (!restaurantName) {
          return jsonResponse({ ok: false, error: 'restaurantName is required' }, 400);
        }
        if (logoUrl && !logoUrl.startsWith('/') && !logoUrl.startsWith('https://') && !logoUrl.startsWith('data:image/')) {
          return jsonResponse({ ok: false, error: 'Invalid logoUrl format' }, 400);
        }

        await ensureSchema(env.DB);
        const now = new Date().toISOString();
        await env.DB.prepare(`
          INSERT INTO settings (id, restaurant_name, restaurant_name_en, logo_url, hotline, whatsapp_number, address, updated_at)
          VALUES (1, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            restaurant_name = excluded.restaurant_name,
            restaurant_name_en = excluded.restaurant_name_en,
            logo_url = excluded.logo_url,
            hotline = excluded.hotline,
            whatsapp_number = excluded.whatsapp_number,
            address = excluded.address,
            updated_at = excluded.updated_at
        `)
          .bind(restaurantName, restaurantNameEn, logoUrl, hotline, whatsapp, address, now)
          .run();

        return jsonResponse({ ok: true, updatedAt: now });
      }

      // 6. Admin Menu Item Upsert
      if (pathname === '/api/menu' && request.method === 'POST') {
        if (!isAuthorizedAdmin(request, env)) {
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

      // 7. Create Order (Customer Checkout)
      if (pathname === '/api/orders' && request.method === 'POST') {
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
          INSERT INTO orders (id, code, customer_name, phone, written_address, branch_id, items_json, subtotal, delivery_fee, total, payment_method, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)
        `)
          .bind(
            id,
            code,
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

      // 8. Admin Orders List
      if (pathname === '/api/orders' && request.method === 'GET') {
        if (!isAuthorizedAdmin(request, env)) {
          return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
        }
        if (!env.DB) {
          return jsonResponse({ ok: false, error: 'Database is not configured' }, 503);
        }
        await ensureSchema(env.DB);
        const res = await env.DB.prepare(
          'SELECT id, code, customer_name, phone, written_address, branch_id, items_json, subtotal, delivery_fee, total, payment_method, status, created_at, updated_at FROM orders ORDER BY created_at DESC LIMIT 200'
        ).all();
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
