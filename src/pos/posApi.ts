import * as XLSX from 'xlsx';
import { apiFetch, safeReadJson } from '../utils/apiAuth';
import {
  PosExtra,
  PosOrder,
  PosOrderDiscount,
  PosOrderItem,
  PosOrderType,
  PosSettings,
  PosShiftClosing,
  PosState,
  PosTable,
} from './posTypes';

export const DEFAULT_POS_SETTINGS: PosSettings = {
  servicePercent: 12,
  serviceEnabled: true,
  taxPercent: 14,
  taxEnabled: true,
  deliveryCommissionType: 'percent',
  deliveryCommissionValue: 10,
  deliveryCommissionBase: 'total',
  managerOverrideLimit: 200,
  maxCashierDiscountPercent: 10,
  creditCustomers: [],
  promoCodes: [],
};

export function calcItemUnitExtras(item: PosOrderItem): number {
  return (item.extras || []).reduce((sum, e) => sum + (Number(e.price) || 0) * (Number(e.qty) || 1), 0);
}

export function calcItemTotal(item: PosOrderItem): number {
  if (item.voided) return 0;
  const raw = (Number(item.price) + calcItemUnitExtras(item)) * (Number(item.qty) || 1);
  return Math.max(0, raw - (Number(item.itemDiscount) || 0));
}

export function computeOrderTotals(
  items: PosOrderItem[],
  discount: PosOrderDiscount | null,
  type: PosOrderType,
  settings: PosSettings
) {
  const activeItems = items.filter((i) => !i.voided);
  const subtotal = activeItems.reduce((sum, i) => sum + calcItemTotal(i), 0);
  let discountAmount = 0;
  if (discount && discount.value > 0) {
    discountAmount =
      discount.type === 'percent'
        ? Math.min(subtotal, Math.round((subtotal * discount.value) * 100) / 100 / 100)
        : Math.min(subtotal, discount.value);
  }
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const serviceEnabled = settings.serviceEnabled !== false;
  const taxEnabled = settings.taxEnabled !== false;
  const servicePercent = type === 'hall' && serviceEnabled ? Math.max(0, Number(settings.servicePercent ?? 12)) : 0;
  const taxPercent = type === 'hall' && taxEnabled ? Math.max(0, Number(settings.taxPercent ?? 14)) : 0;
  const serviceAmount = Math.round(afterDiscount * (servicePercent / 100) * 100) / 100;
  const taxAmount = Math.round((afterDiscount + serviceAmount) * (taxPercent / 100) * 100) / 100;
  const total = Math.round((afterDiscount + serviceAmount + taxAmount) * 100) / 100;

  let commissionAmount = 0;
  if (type === 'delivery') {
    if (settings.deliveryCommissionType === 'fixed') {
      commissionAmount = Number(settings.deliveryCommissionValue) || 0;
    } else {
      commissionAmount = Math.round(total * ((Number(settings.deliveryCommissionValue) || 0) / 100) * 100) / 100;
    }
  }
  const netAmount = Math.max(0, Math.round((total - commissionAmount) * 100) / 100);

  return {
    subtotal,
    discountAmount,
    servicePercent,
    taxPercent,
    serviceAmount,
    taxAmount,
    total,
    commissionAmount,
    netAmount,
  };
}

export function formatElapsedHms(openedAtIso: string, nowMs: number = Date.now()): string {
  const start = new Date(openedAtIso).getTime();
  if (!Number.isFinite(start)) return '00:00:00';
  const totalSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getElapsedMinutes(openedAtIso: string, nowMs: number = Date.now()): number {
  const start = new Date(openedAtIso).getTime();
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.floor((nowMs - start) / 60000));
}

export function formatShortTimer(openedAtIso: string, nowMs: number = Date.now()): string {
  const mins = getElapsedMinutes(openedAtIso, nowMs);
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${String(hrs).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function nextDailySequence(orders: PosOrder[], type: PosOrderType): number {
  const today = new Date().toISOString().slice(0, 10);
  const todays = orders.filter((o) => o.type === type && (o.openedAt || '').slice(0, 10) === today);
  const maxSeq = todays.reduce((m, o) => Math.max(m, Number(o.dailySeq) || 0), 0);
  return maxSeq + 1;
}

export function exportRowsToExcel(filename: string, sheetName: string, rows: Record<string, any>[]) {
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ 'لا توجد بيانات': '-' }]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export async function fetchPosState(): Promise<{ ok: true; state: PosState } | { ok: false; error: string }> {
  try {
    const res = await apiFetch('/api/pos/state', { cache: 'no-store' });
    const parsed = await safeReadJson<any>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error };
    if (!res.ok || parsed.data?.ok === false) {
      return { ok: false, error: parsed.data?.error || 'تعذر تحميل بيانات الكاشير.' };
    }
    return {
      ok: true,
      state: {
        tables: parsed.data.tables || [],
        extras: parsed.data.extras || [],
        orders: parsed.data.orders || [],
        voidLogs: parsed.data.voidLogs || [],
        holdLogs: parsed.data.holdLogs || [],
        discountLogs: parsed.data.discountLogs || [],
        transferLogs: parsed.data.transferLogs || [],
        closings: parsed.data.closings || [],
        settings: { ...DEFAULT_POS_SETTINGS, ...(parsed.data.settings || {}) },
        shiftLocks: parsed.data.shiftLocks || {},
      },
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'تعذر الاتصال بالخادم.' };
  }
}

async function posPost(url: string, body: any): Promise<{ ok: boolean; data?: any; error?: string }> {
  try {
    const res = await apiFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const parsed = await safeReadJson<any>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error };
    if (!res.ok || parsed.data?.ok === false) {
      return { ok: false, error: parsed.data?.error || 'حدث خطأ في العملية.' };
    }
    return { ok: true, data: parsed.data };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'تعذر الاتصال بالخادم.' };
  }
}

export const apiSavePosOrder = (order: PosOrder, isNew = false) =>
  posPost('/api/pos/orders', { order, isNew });

export const apiClosePosOrder = (order: PosOrder) =>
  posPost('/api/pos/close-order', {
    orderId: order.id,
    order,
    payments: order.payments,
    paidBills: order.paidBills,
  });

export const apiCancelPosOrder = (order: PosOrder, status: 'voided' | 'cancelled' = 'voided') =>
  posPost('/api/pos/cancel-order', { orderId: order.id, order, status });

export const apiReleasePosTable = (tableId: string) =>
  posPost('/api/pos/release-table', { tableId });

export const apiSavePosTable = (table: Partial<PosTable>) =>
  posPost('/api/pos/tables', table);

export const apiDeletePosTable = async (id: string) => {
  const res = await apiFetch(`/api/pos/tables/${encodeURIComponent(id)}`, { method: 'DELETE' });
  const parsed = await safeReadJson<any>(res);
  return { ok: Boolean(res.ok && parsed.parsed && parsed.data?.ok !== false), error: parsed.parsed ? parsed.data?.error : parsed.error };
};

export const apiSavePosExtra = (extra: Partial<PosExtra>) =>
  posPost('/api/pos/extras', extra);

export const apiDeletePosExtra = async (id: string) => {
  const res = await apiFetch(`/api/pos/extras/${encodeURIComponent(id)}`, { method: 'DELETE' });
  const parsed = await safeReadJson<any>(res);
  return { ok: Boolean(res.ok && parsed.parsed && parsed.data?.ok !== false), error: parsed.parsed ? parsed.data?.error : parsed.error };
};

export const apiSavePosSettings = (settings: Partial<PosSettings>) =>
  posPost('/api/pos/settings', settings);

export const apiRecordPosVoid = (payload: {
  orderId: string;
  invoiceNumber: string;
  tableCode: string;
  itemName: string;
  price: number;
  qty: number;
  total: number;
  reason: string;
  note: string;
  managerPassword?: string;
}) => posPost('/api/pos/void', payload);

export const apiRecordPosHold = (payload: {
  action?: 'hold' | 'release';
  id?: string;
  orderId?: string;
  invoiceNumber?: string;
  tableCode?: string;
  itemName?: string;
  durationMin?: number | null;
}) => posPost('/api/pos/hold', payload);

export const apiRecordPosDiscount = (payload: {
  orderId: string;
  invoiceNumber: string;
  type: 'percent' | 'fixed';
  value: number;
  percentEquivalent: number;
  amount: number;
  code?: string;
  reason?: string;
  customerName?: string;
  managerPassword?: string;
}) => posPost('/api/pos/discount', payload);

export const apiRecordPosTransfer = (payload: {
  orderId: string;
  invoiceNumber: string;
  fromTable: string;
  toTable: string;
}) => posPost('/api/pos/transfer', payload);

export const apiVerifyManagerPassword = (password: string) =>
  posPost('/api/pos/verify-manager', { password });

export const apiCloseCashierShift = (closing: PosShiftClosing) =>
  posPost('/api/pos/closings', { closing });

export const apiUnlockCashierShift = (cashierUid: string) =>
  posPost('/api/pos/unlock-shift', { cashierUid });
