import { ensureCoreSchema, getDbBinding } from '../_init.js';
import { authenticateAdmin, json } from '../_auth.js';

export async function onRequest(context) {
  const { request, env, params } = context;
  const method = request.method.toUpperCase();
  const id = String(params?.id || '').trim();

  if (!id) {
    return json({ ok: false, success: false, error: 'معرف الصنف غير صالح.' }, 400);
  }

  try {
    const db = getDbBinding(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات D1 غير مربوطة.' }, 500);
    }
    await ensureCoreSchema(db);

    const auth = await authenticateAdmin(request, env);
    if (!auth) {
      return json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول بحساب الإدارة.' }, 401);
    }

    if (method === 'DELETE') {
      await db.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
      return json({ ok: true, success: true, message: 'تم الحذف بنجاح', deleted: id });
    }

    if (method === 'PUT' || method === 'PATCH') {
      const existing = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first();
      if (!existing) {
        return json({ ok: false, success: false, error: 'الصنف غير موجود.' }, 404);
      }
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, success: false, error: 'بيانات التحديث غير صالحة.' }, 400);
      }
      const now = new Date().toISOString();
      const nameAr = body.name_ar ?? body.name ?? existing.name_ar;
      const nameEn = body.name_en ?? body.nameEn ?? existing.name_en;
      const descAr = body.desc_ar ?? body.desc ?? existing.desc_ar;
      const descEn = body.desc_en ?? body.descEn ?? existing.desc_en;
      const price = body.price !== undefined ? Number(body.price) : Number(existing.price);
      const cost = body.cost !== undefined ? (body.cost === null || body.cost === '' ? null : Number(body.cost)) : existing.cost;
      const category = body.category !== undefined ? String(body.category) : existing.category;
      const image = body.image !== undefined ? String(body.image || '') : existing.image;
      const isAvailable = body.isAvailable !== undefined ? (body.isAvailable ? 1 : 0) : existing.is_available;
      const pinned = body.pinnedBestSeller !== undefined ? (body.pinnedBestSeller ? 1 : 0) : existing.pinned_best_seller;
      const bogo = body.bogoOffer !== undefined ? (body.bogoOffer ? 1 : 0) : existing.bogo_offer;

      await db
        .prepare(
          `UPDATE products SET
            name_ar = ?, name_en = ?, desc_ar = ?, desc_en = ?, price = ?, cost = ?,
            category = ?, image = ?, is_available = ?, pinned_best_seller = ?, bogo_offer = ?, updated_at = ?
          WHERE id = ?`
        )
        .bind(nameAr, nameEn, descAr, descEn, price, cost, category, image, isAvailable, pinned, bogo, now, id)
        .run();

      return json({ ok: true, success: true, message: 'تم الحفظ بنجاح', id });
    }

    return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ أثناء تعديل الصنف.' }, 500);
  }
}
