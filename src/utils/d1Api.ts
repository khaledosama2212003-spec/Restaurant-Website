import { apiFetch, safeReadJson } from './apiAuth';

export interface DbProduct {
  id: string;
  name: string;
  name_ar: string;
  nameEn: string;
  name_en: string;
  desc: string;
  descEn: string;
  price: number;
  cost?: number;
  unit?: string;
  category: string;
  image: string;
  stockQuantity: number;
  isAvailable: boolean;
  active: boolean;
  pinnedBestSeller: boolean;
  bogoOffer: boolean;
  updated_at?: string;
}

export interface DbTable {
  id: string;
  name: string;
  branch_id: string;
  branchId: string;
  table_number: number;
  tableNumber: number;
  seats: number;
  location: string;
  status: string;
  opened_at?: string;
  cashier_email?: string;
  updated_at?: string;
}

export async function fetchProductsFromDb(): Promise<{
  ok: boolean;
  products?: DbProduct[];
  error?: string;
}> {
  try {
    const res = await fetch('/api/products', { cache: 'no-store' });
    const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; products?: DbProduct[]; error?: string }>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error || 'تعذر قراءة الأصناف من الخادم.' };
    if (!res.ok || parsed.data.ok === false || parsed.data.success === false) {
      return { ok: false, error: parsed.data.error || 'تعذر تحميل الأصناف من قاعدة البيانات.' };
    }
    return { ok: true, products: Array.isArray(parsed.data.products) ? parsed.data.products : [] };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم.' };
  }
}

export async function saveProductToDb(
  payload: Record<string, unknown>
): Promise<{ ok: boolean; product?: DbProduct; error?: string }> {
  try {
    const res = await apiFetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; product?: DbProduct; error?: string }>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error || 'تعذر قراءة رد الخادم.' };
    if (!res.ok || parsed.data.ok === false || parsed.data.success === false) {
      return { ok: false, error: parsed.data.error || 'فشل حفظ الصنف في قاعدة البيانات.' };
    }
    return { ok: true, product: parsed.data.product };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم أثناء حفظ الصنف.' };
  }
}

export async function deleteProductFromDb(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`/api/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; error?: string }>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error || 'تعذر قراءة رد الخادم.' };
    if (!res.ok || parsed.data.ok === false || parsed.data.success === false) {
      return { ok: false, error: parsed.data.error || 'فشل حذف الصنف من قاعدة البيانات.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم أثناء حذف الصنف.' };
  }
}

export async function updateTableInDb(
  id: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; table?: DbTable; error?: string }> {
  try {
    const res = await apiFetch(`/api/tables/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; table?: DbTable; error?: string }>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error || 'تعذر قراءة رد الخادم.' };
    if (!res.ok || parsed.data.ok === false || parsed.data.success === false) {
      return { ok: false, error: parsed.data.error || 'فشل تحديث حالة الطاولة في قاعدة البيانات.' };
    }
    return { ok: true, table: parsed.data.table };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم أثناء حفظ الطاولة.' };
  }
}
