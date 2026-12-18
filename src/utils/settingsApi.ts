import { apiFetch, safeReadJson } from './apiAuth';

export interface AppDbSettings {
  whatsapp_number: string;
  restaurant_name: string;
  restaurant_address: string;
  restaurant_phone: string;
  logo_url: string;
  delivery_fee: string;
  min_order: string;
  restaurant_commission_percent: string;
  payment_gateway_active: 'paymob' | 'fawry' | 'manual' | string;
  working_hours: string;
  vodafone_cash_number?: string;
  instapay_handle?: string;
  service_fee_percent?: string;
  service_fee_enabled?: string;
  tax_percent?: string;
  tax_enabled?: string;
  [key: string]: string | undefined;
}

export const DEFAULT_DB_SETTINGS: AppDbSettings = {
  whatsapp_number: '01034285561',
  restaurant_name: 'مطعم النمر',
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

export async function fetchDbSettings(): Promise<{
  ok: boolean;
  settings?: AppDbSettings;
  error?: string;
}> {
  try {
    const res = await fetch('/api/settings', { cache: 'no-store' });
    const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; settings?: AppDbSettings; error?: string }>(res);
    if (!parsed.parsed) {
      return { ok: false, error: parsed.error || 'تعذر قراءة رد الإعدادات من الخادم.' };
    }
    if (!res.ok || parsed.data.ok === false || parsed.data.success === false) {
      return { ok: false, error: parsed.data.error || 'تعذر تحميل الإعدادات من قاعدة البيانات.' };
    }
    const merged: AppDbSettings = {
      ...DEFAULT_DB_SETTINGS,
      ...(parsed.data.settings || {}),
    };
    return { ok: true, settings: merged };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم.' };
  }
}

export async function saveDbSettings(
  payload: Partial<AppDbSettings> | { key: string; value: string }
): Promise<{
  ok: boolean;
  settings?: AppDbSettings;
  error?: string;
}> {
  try {
    const body =
      'key' in payload && typeof payload.key === 'string' && 'value' in payload
        ? { key: payload.key, value: String(payload.value ?? '') }
        : { settings: payload };
    const res = await apiFetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; settings?: AppDbSettings; error?: string }>(res);
    if (!parsed.parsed) {
      return { ok: false, error: parsed.error || 'تعذر قراءة رد الخادم.' };
    }
    if (!res.ok || parsed.data.ok === false || parsed.data.success === false) {
      return { ok: false, error: parsed.data.error || 'تعذر حفظ الإعدادات في قاعدة البيانات.' };
    }
    return {
      ok: true,
      settings: {
        ...DEFAULT_DB_SETTINGS,
        ...(parsed.data.settings || {}),
      },
    };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم أثناء الحفظ.' };
  }
}
