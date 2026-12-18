import { ensureCoreSchema, getDbBinding } from './_init.js';
import { authenticateStaff, json } from './_auth.js';

function mapTableRow(row) {
  return {
    id: String(row.id),
    name: String(row.name || (row.table_number ? `طاولة ${row.table_number}` : row.id)),
    branch_id: String(row.branch_id || 'downtown'),
    branchId: String(row.branch_id || 'downtown'),
    table_number: Number(row.table_number || 0),
    tableNumber: Number(row.table_number || 0),
    seats: Number(row.seats || 4),
    location: String(row.location || 'indoor'),
    status: String(row.status || 'available'),
    opened_at: row.opened_at ? String(row.opened_at) : '',
    cashier_email: row.cashier_email ? String(row.cashier_email) : '',
    updated_at: row.updated_at ? String(row.updated_at) : '',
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
      const url = new URL(request.url);
      const branchFilter = (url.searchParams.get('branchId') || url.searchParams.get('branch_id') || '').trim();
      const res = branchFilter
        ? await db.prepare('SELECT * FROM tables WHERE branch_id = ? ORDER BY table_number ASC, id ASC').bind(branchFilter).all()
        : await db.prepare('SELECT * FROM tables ORDER BY branch_id ASC, table_number ASC, id ASC').all();
      const tables = (res?.results || []).map(mapTableRow);
      return json({ ok: true, success: true, tables });
    }

    if (method === 'POST' || method === 'PUT') {
      const auth = await authenticateStaff(request, env);
      if (!auth) {
        return json({ ok: false, success: false, error: 'غير مصرح — يرجى تسجيل الدخول.' }, 401);
      }

      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, success: false, error: 'بيانات الطاولة غير صالحة.' }, 400);
      }

      const now = new Date().toISOString();
      const items = Array.isArray(body.tables) ? body.tables : [body];

      for (const t of items) {
        const branchId = String(t.branch_id || t.branchId || body.branchId || 'downtown').trim() || 'downtown';
        const tableNumber = Math.round(Number(t.table_number ?? t.tableNumber ?? 0)) || 0;
        const id = String(t.id || '').trim() || `tbl_${branchId}_${tableNumber || Date.now()}`;
        const name = String(t.name || (tableNumber ? `طاولة ${tableNumber}` : id)).trim();
        const seats = Number(t.seats) || 4;
        const location = String(t.location || 'indoor').trim();
        const status = String(t.status || 'available').trim();
        const openedAt = t.opened_at !== undefined ? String(t.opened_at || '') : '';
        const cashierEmail = t.cashier_email !== undefined ? String(t.cashier_email || '') : '';

        await db
          .prepare(
            `INSERT INTO tables (id, name, branch_id, table_number, seats, location, status, opened_at, cashier_email, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               branch_id = excluded.branch_id,
               table_number = excluded.table_number,
               seats = excluded.seats,
               location = excluded.location,
               status = excluded.status,
               opened_at = excluded.opened_at,
               cashier_email = excluded.cashier_email,
               updated_at = excluded.updated_at`
          )
          .bind(id, name, branchId, tableNumber, seats, location, status, openedAt, cashierEmail, now)
          .run();
      }

      const all = await db.prepare('SELECT * FROM tables ORDER BY branch_id ASC, table_number ASC, id ASC').all();
      return json({
        ok: true,
        success: true,
        message: 'تم الحفظ بنجاح',
        tables: (all?.results || []).map(mapTableRow),
      });
    }

    return json({ ok: false, success: false, error: 'Method not allowed' }, 405);
  } catch (err) {
    return json({ ok: false, success: false, error: err?.message || 'حدث خطأ أثناء حفظ الطاولات.' }, 500);
  }
}
