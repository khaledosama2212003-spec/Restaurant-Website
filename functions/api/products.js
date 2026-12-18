import { ensureCoreSchema, getDbBinding } from './_init.js';
import { authenticateAdmin, json } from './_auth.js';

function mapProductRow(row) {
  return {
    id: String(row.id),
    name: String(row.name_ar || row.name || ''),
    name_ar: String(row.name_ar || row.name || ''),
    nameEn: String(row.name_en || ''),
    name_en: String(row.name_en || ''),
    desc: String(row.desc_ar || ''),
    descEn: String(row.desc_en || ''),
    price: Number(row.price) || 0,
    cost: row.cost === null || row.cost === undefined ? undefined : Number(row.cost),
    unit: row.unit ? String(row.unit) : undefined,
    category: String(row.category || 'mains'),
    image: row.image ? String(row.image) : '',
    stockQuantity: row.stock_quantity === null || row.stock_quantity === undefined ? -1 : Number(row.stock_quantity),
    isAvailable: Number(row.is_available ?? row.active ?? 1) !== 0,
    active: Number(row.active ?? 1) !== 0,
    pinnedBestSeller: Number(row.pinned_best_seller || 0) !== 0,
    bogoOffer: Number(row.bogo_offer || 0) !== 0,
    updated_at: row.updated_at || '',
  };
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

    if (method === 'GET') {
      const res = await db.prepare('SELECT * FROM products ORDER BY updated_at DESC, name_ar ASC').all();
      const products = (res?.results || []).map(mapProductRow);
      return json({ ok: true, success: true, products });
    }

    if (method === 'POST' || method === 'PUT') {
      const auth = await authenticateAdmin(request, env);
      if (!auth) {
        return json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول بحساب الإدارة.' }, 401);
      }

      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, success: false, error: 'بيانات الصنف غير صالحة.' }, 400);
      }

      const nameAr = String(body.name_ar ?? body.name ?? '').trim();
      const nameEn = String(body.name_en ?? body.nameEn ?? '').trim();
      const price = Number(body.price);
      if (!nameAr) {
        return json({ ok: false, success: false, error: 'اسم الصنف بالعربي مطلوب.' }, 400);
      }
      if (!Number.isFinite(price) || price < 0) {
        return json({ ok: false, success: false, error: 'سعر الصنف غير صالح.' }, 400);
      }

      const id = String(body.id || '').trim() || `prd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const descAr = String(body.desc_ar ?? body.desc ?? '').trim();
      const descEn = String(body.desc_en ?? body.descEn ?? '').trim();
      const cost = body.cost !== undefined && body.cost !== null && body.cost !== '' ? Number(body.cost) : null;
      const unit = body.unit ? String(body.unit).trim() : null;
      const category = String(body.category || 'mains').trim();
      const image = String(body.image || '').trim();
      const stockQuantity = Number.isFinite(Number(body.stockQuantity ?? body.stock_quantity))
        ? Math.round(Number(body.stockQuantity ?? body.stock_quantity))
        : -1;
      const isAvailable = body.isAvailable === false || body.is_available === 0 ? 0 : 1;
      const active = body.active === false || body.active === 0 ? 0 : 1;
      const pinned = body.pinnedBestSeller || body.pinned_best_seller ? 1 : 0;
      const bogo = body.bogoOffer || body.bogo_offer ? 1 : 0;
      const now = new Date().toISOString();

      await db
        .prepare(
          `INSERT INTO products (
            id, name_ar, name_en, desc_ar, desc_en, price, cost, unit, category, image,
            stock_quantity, active, is_available, pinned_best_seller, bogo_offer, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name_ar = excluded.name_ar,
            name_en = excluded.name_en,
            desc_ar = excluded.desc_ar,
            desc_en = excluded.desc_en,
            price = excluded.price,
            cost = excluded.cost,
            unit = excluded.unit,
            category = excluded.category,
            image = excluded.image,
            stock_quantity = excluded.stock_quantity,
            active = excluded.active,
            is_available = excluded.is_available,
            pinned_best_seller = excluded.pinned_best_seller,
            bogo_offer = excluded.bogo_offer,
            updated_at = excluded.updated_at`
        )
        .bind(id, nameAr, nameEn, descAr, descEn, price, cost, unit, category, image, stockQuantity, active, isAvailable, pinned, bogo, now)
        .run();

      const saved = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first();
      return json({
        ok: true,
        success: true,
        message: 'تم الحفظ بنجاح',
        product: saved ? mapProductRow(saved) : { id, name: nameAr, name_ar: nameAr, nameEn, name_en: nameEn, price, category, image, isAvailable: Boolean(isAvailable) },
      });
    }

    return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ في حفظ الأصناف.' }, 500);
  }
}
