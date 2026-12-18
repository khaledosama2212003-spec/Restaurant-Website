import { DEFAULT_SETTINGS_MAP, ensureCoreSchema, getDbBinding, getSettingsKvInfo } from './_init.js';
import { authenticateAdmin, json } from './_auth.js';

const OWNER_ONLY_KEYS = new Set([
  'service_fee_percent',
  'service_fee_enabled',
  'tax_percent',
  'tax_enabled',
]);

const ALLOWED_KEYS = new Set([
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

async function readAllSettings(db, kvTable) {
  const res = await db.prepare(`SELECT key, value, updated_at FROM ${kvTable}`).all();
  const map = { ...DEFAULT_SETTINGS_MAP };
  let lastUpdated = '';
  for (const row of res?.results || []) {
    if (row?.key) {
      map[row.key] = row.value === null || row.value === undefined ? '' : String(row.value);
      if (row.updated_at && String(row.updated_at) > lastUpdated) {
        lastUpdated = String(row.updated_at);
      }
    }
  }
  return { settings: map, updated_at: lastUpdated };
}

async function syncCompanionTables(db, updates, now, hasLegacySettingsRow) {
  if (hasLegacySettingsRow) {
    try {
      const cols = [];
      const vals = [];
      if (updates.restaurant_name !== undefined) { cols.push('restaurant_name = ?'); vals.push(updates.restaurant_name); }
      if (updates.restaurant_name_en !== undefined) { cols.push('restaurant_name_en = ?'); vals.push(updates.restaurant_name_en); }
      if (updates.restaurant_address !== undefined) { cols.push('address = ?'); vals.push(updates.restaurant_address); }
      if (updates.restaurant_phone !== undefined) { cols.push('hotline = ?'); vals.push(updates.restaurant_phone); }
      if (updates.whatsapp_number !== undefined) { cols.push('whatsapp_number = ?'); vals.push(updates.whatsapp_number); }
      if (updates.logo_url !== undefined) { cols.push('logo_url = ?'); vals.push(updates.logo_url); }
      if (updates.welcome_message !== undefined) { cols.push('welcome_message = ?'); vals.push(updates.welcome_message); }
      if (cols.length > 0) {
        cols.push('updated_at = ?');
        vals.push(now);
        await db.prepare(`UPDATE settings SET ${cols.join(', ')} WHERE id = 1`).bind(...vals).run();
      }
    } catch {
      // ignore if legacy row missing
    }
  }

  try {
    const suiteRow = await db.prepare('SELECT settings_json FROM suite_settings WHERE id = 1').first();
    const raw = suiteRow?.settings_json;
    if (raw) {
      const cur = JSON.parse(raw);
      let changed = false;
      if (updates.restaurant_name !== undefined) { cur.restaurantName = updates.restaurant_name; changed = true; }
      if (updates.logo_url !== undefined) { cur.logoUrl = updates.logo_url; changed = true; }
      if (updates.whatsapp_number !== undefined) {
        cur.whatsappSupport = updates.whatsapp_number;
        cur.whatsappReportPhone = updates.whatsapp_number;
        changed = true;
      }
      if (updates.instapay_handle !== undefined) { cur.instapayHandle = updates.instapay_handle; changed = true; }
      if (updates.vodafone_cash_number !== undefined) { cur.vodafoneCashNumber = updates.vodafone_cash_number; changed = true; }
      if (changed) {
        await db
          .prepare('UPDATE suite_settings SET settings_json = ?, updated_at = ? WHERE id = 1')
          .bind(JSON.stringify(cur), now)
          .run();
      }
    }
  } catch {
    // ignore if table not present
  }

  try {
    const needsPosSync =
      updates.restaurant_commission_percent !== undefined ||
      updates.service_fee_percent !== undefined ||
      updates.service_fee_enabled !== undefined ||
      updates.tax_percent !== undefined ||
      updates.tax_enabled !== undefined;
    if (needsPosSync) {
      const posRow = await db.prepare('SELECT settings_json FROM pos_settings WHERE id = 1').first();
      if (posRow?.settings_json) {
        const cur = JSON.parse(posRow.settings_json);
        if (updates.restaurant_commission_percent !== undefined) {
          cur.deliveryCommissionValue = Number(updates.restaurant_commission_percent) || 0;
        }
        if (updates.service_fee_percent !== undefined) {
          cur.servicePercent = Math.max(0, Number(updates.service_fee_percent) || 0);
        }
        if (updates.service_fee_enabled !== undefined) {
          cur.serviceEnabled = updates.service_fee_enabled !== '0' && updates.service_fee_enabled !== 'false';
        }
        if (updates.tax_percent !== undefined) {
          cur.taxPercent = Math.max(0, Number(updates.tax_percent) || 0);
        }
        if (updates.tax_enabled !== undefined) {
          cur.taxEnabled = updates.tax_enabled !== '0' && updates.tax_enabled !== 'false';
        }
        await db
          .prepare('UPDATE pos_settings SET settings_json = ?, updated_at = ? WHERE id = 1')
          .bind(JSON.stringify(cur), now)
          .run();
      }
    }
  } catch {
    // ignore if table not present
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  try {
    const db = getDbBinding(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات D1 غير مربوطة.' }, 500);
    }
    await ensureCoreSchema(db);
    const { kvTable, hasLegacySettingsRow } = await getSettingsKvInfo(db);

    if (method === 'GET') {
      const { settings, updated_at } = await readAllSettings(db, kvTable);
      return json({
        ok: true,
        success: true,
        settings,
        ...settings,
        table: kvTable,
        updated_at,
      });
    }

    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      const auth = await authenticateAdmin(request, env);
      if (!auth) {
        return json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول بحساب الإدارة.' }, 401);
      }

      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, success: false, error: 'بيانات الإعدادات غير صالحة.' }, 400);
      }

      const rawUpdates = {};
      if (typeof body.key === 'string' && body.value !== undefined) {
        rawUpdates[body.key.trim()] = body.value;
      } else if (body.settings && typeof body.settings === 'object') {
        Object.assign(rawUpdates, body.settings);
      } else {
        Object.assign(rawUpdates, body);
      }

      const isOwner =
        auth.role === 'owner' ||
        String(auth.email || '').toLowerCase() === 'admin@elmotam.com' ||
        auth.provider === 'token';

      const updates = {};
      for (const [k, v] of Object.entries(rawUpdates)) {
        const key = String(k || '').trim();
        if (!ALLOWED_KEYS.has(key)) continue;
        if (OWNER_ONLY_KEYS.has(key) && !isOwner) {
          return json(
            { ok: false, success: false, error: 'تعديل إعدادات الضرائب والخدمة متاح للمالك فقط.' },
            403
          );
        }
        updates[key] = v === null || v === undefined ? '' : String(v).trim();
      }

      if (Object.keys(updates).length === 0) {
        return json({ ok: false, success: false, error: 'لا توجد إعدادات صالحة للحفظ.' }, 400);
      }

      const now = new Date().toISOString();
      for (const [key, value] of Object.entries(updates)) {
        await db
          .prepare(
            `INSERT INTO ${kvTable} (key, value, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          )
          .bind(key, value, now)
          .run();
      }

      await syncCompanionTables(db, updates, now, hasLegacySettingsRow);

      const { settings, updated_at } = await readAllSettings(db, kvTable);
      return json({
        ok: true,
        success: true,
        message: 'تم الحفظ بنجاح',
        settings,
        updated_at,
      });
    }

    return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
  } catch (err) {
    return json(
      { ok: false, success: false, error: err?.message || 'حدث خطأ أثناء التعامل مع الإعدادات.' },
      500
    );
  }
}
