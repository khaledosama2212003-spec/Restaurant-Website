import { ensureCoreSchema, getDbBinding } from '../_init.js';
import { authenticateStaff, json } from '../_auth.js';

export async function onRequest(context) {
  const { request, env, params } = context;
  const method = request.method.toUpperCase();
  const id = String(params?.id || '').trim();

  if (!id) {
    return json({ ok: false, success: false, error: 'معرف الطاولة غير صالح.' }, 400);
  }

  try {
    const db = getDbBinding(env);
    if (!db) {
      return json({ ok: false, success: false, error: 'قاعدة البيانات D1 غير مربوطة.' }, 500);
    }
    await ensureCoreSchema(db);

    const auth = await authenticateStaff(request, env);
    if (!auth) {
      return json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول.' }, 401);
    }

    if (method === 'PATCH' || method === 'PUT' || method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, success: false, error: 'بيانات تحديث الطاولة غير صالحة.' }, 400);
      }

      const existing = await db.prepare('SELECT * FROM tables WHERE id = ?').bind(id).first();
      const now = new Date().toISOString();
      const role = String(auth.role || '').toLowerCase();
      const canEditType = role === 'owner' || role === 'admin' || role === 'hall_cashier' || role === 'cashier' || auth.provider === 'token';
      if ((body.type !== undefined || body.location !== undefined) && !canEditType) {
        return json({ ok: false, success: false, error: 'تعديل نوع الطاولة متاح لكاشير الصالة والمالك فقط.' }, 403);
      }

      const rawTypeVal = String(body.type || body.location || existing?.type || existing?.location || '').trim();
      const type =
        rawTypeVal === 'VIP' || rawTypeVal.toLowerCase() === 'vip'
          ? 'VIP'
          : rawTypeVal === 'تراس' || rawTypeVal.toLowerCase() === 'terrace'
          ? 'تراس'
          : 'عادية';
      const location = type === 'VIP' ? 'vip' : type === 'تراس' ? 'terrace' : 'indoor';

      const branchId = String(body.branch_id || body.branchId || existing?.branch_id || 'downtown').trim();
      const tableNumber = Number(body.table_number ?? body.tableNumber ?? existing?.table_number ?? 0) || 0;
      const name = String(body.name || existing?.name || (tableNumber ? `طاولة ${tableNumber}` : id)).trim();
      const seats = Number(body.seats ?? existing?.seats ?? 4) || 4;
      const status = String(body.status || existing?.status || 'available').trim();
      const currentOrderId =
        status === 'available'
          ? null
          : body.current_order_id !== undefined
          ? body.current_order_id
            ? String(body.current_order_id)
            : null
          : existing?.current_order_id || null;
      const openedAt =
        status === 'available'
          ? ''
          : body.opened_at !== undefined
          ? String(body.opened_at || '')
          : status === 'reserved' || status === 'occupied'
          ? existing?.opened_at || now
          : '';
      const cashierEmail =
        status === 'available'
          ? ''
          : body.cashier_email !== undefined
          ? String(body.cashier_email || '')
          : String(existing?.cashier_email || auth.email || '');

      await db
        .prepare(
          `INSERT INTO tables (id, name, branch_id, table_number, seats, location, type, status, current_order_id, opened_at, cashier_email, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             branch_id = excluded.branch_id,
             table_number = excluded.table_number,
             seats = excluded.seats,
             location = excluded.location,
             type = excluded.type,
             status = excluded.status,
             current_order_id = excluded.current_order_id,
             opened_at = excluded.opened_at,
             cashier_email = excluded.cashier_email,
             updated_at = excluded.updated_at`
        )
        .bind(id, name, branchId, tableNumber, seats, location, type, status, currentOrderId, openedAt, cashierEmail, now)
        .run();

      const updated = await db.prepare('SELECT * FROM tables WHERE id = ?').bind(id).first();
      return json({
        ok: true,
        success: true,
        message: 'تم الحفظ بنجاح',
        table: updated || { id, name, branch_id: branchId, table_number: tableNumber, seats, location, type, status, current_order_id: currentOrderId, opened_at: openedAt },
      });
    }

    if (method === 'DELETE') {
      await db.prepare('DELETE FROM tables WHERE id = ?').bind(id).run();
      return json({ ok: true, success: true, message: 'تم الحذف بنجاح', deleted: id });
    }

    return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ أثناء تحديث الطاولة.' }, 500);
  }
}
