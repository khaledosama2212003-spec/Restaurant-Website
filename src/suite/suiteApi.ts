import { apiFetch, safeReadJson } from '../utils/apiAuth';
import {
  DEFAULT_SUITE_SETTINGS,
  SuiteBranch,
  SuiteCoupon,
  SuiteEmployee,
  SuiteInventoryItem,
  SuitePublicState,
  SuiteRecipe,
  SuiteReservation,
  SuiteSettings,
  SuiteState,
  SuiteSupplier,
} from './suiteTypes';

function getOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return 'https://alnimr-restaurant.pages.dev';
}

export async function fetchSuiteState(): Promise<{ ok: boolean; data?: SuiteState; error?: string }> {
  try {
    const res = await apiFetch('/api/suite/state');
    const parsed = await safeReadJson<{ ok?: boolean; error?: string } & Partial<SuiteState>>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error };
    if (!res.ok || parsed.data.ok === false) return { ok: false, error: parsed.data.error || 'تعذر تحميل البيانات' };
    return {
      ok: true,
      data: {
        coupons: parsed.data.coupons || [],
        loyaltyAccounts: parsed.data.loyaltyAccounts || [],
        loyaltyLogs: parsed.data.loyaltyLogs || [],
        inventory: parsed.data.inventory || [],
        recipes: parsed.data.recipes || [],
        suppliers: parsed.data.suppliers || [],
        purchaseInvoices: parsed.data.purchaseInvoices || [],
        employees: parsed.data.employees || [],
        attendance: parsed.data.attendance || [],
        reviews: parsed.data.reviews || [],
        branches: parsed.data.branches || [],
        reservations: parsed.data.reservations || [],
        installments: parsed.data.installments || [],
        backups: parsed.data.backups || [],
        settings: { ...DEFAULT_SUITE_SETTINGS, ...(parsed.data.settings || {}) },
      },
    };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function fetchSuitePublic(): Promise<{ ok: boolean; data?: SuitePublicState }> {
  try {
    const res = await fetch('/api/suite/public');
    const parsed = await safeReadJson<{ ok?: boolean } & Partial<SuitePublicState>>(res);
    if (!parsed.parsed || !res.ok) return { ok: false };
    return {
      ok: true,
      data: {
        settings: { ...DEFAULT_SUITE_SETTINGS, ...(parsed.data.settings || {}) },
        branches: parsed.data.branches || [],
        tables: parsed.data.tables || [],
        bookedSlots: parsed.data.bookedSlots || [],
        extras: parsed.data.extras || [],
      },
    };
  } catch {
    return { ok: false };
  }
}

async function postJson<T = any>(path: string, body: unknown, auth = true): Promise<{ ok: boolean; data?: T; error?: string }> {
  try {
    const res = auth
      ? await apiFetch(path, { method: 'POST', body: JSON.stringify(body) })
      : await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
    const parsed = await safeReadJson<{ ok?: boolean; error?: string } & T>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error };
    if (!res.ok || parsed.data.ok === false) return { ok: false, error: parsed.data.error || 'حدث خطأ' };
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

async function delJson(path: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(path, { method: 'DELETE' });
    const parsed = await safeReadJson<{ ok?: boolean; error?: string }>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error };
    if (!res.ok || parsed.data.ok === false) return { ok: false, error: parsed.data.error || 'تعذر الحذف' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

// Coupons
export const saveSuiteCoupon = (coupon: Partial<SuiteCoupon>) => postJson('/api/suite/coupons', coupon);
export const deleteSuiteCoupon = (id: string) => delJson(`/api/suite/coupons/${encodeURIComponent(id)}`);
export const validateSuiteCoupon = (code: string, subtotal: number, scope: 'hall' | 'delivery') =>
  postJson<{ coupon?: SuiteCoupon; discountAmount?: number }>('/api/suite/coupons/validate', { code, subtotal, scope }, false);
export const redeemSuiteCoupon = (code: string, discountAmount: number) =>
  postJson('/api/suite/coupons/redeem', { code, discountAmount }, false);

// Loyalty
export const lookupLoyaltyByPhone = (phone: string) =>
  postJson<{ account: { phone: string; name: string; birthday: string; points: number; totalSpent: number } | null }>(
    '/api/suite/loyalty/lookup',
    { phone },
    false
  );
export const earnLoyaltyPoints = (phone: string, name: string, spent: number, note?: string, birthday?: string) =>
  postJson('/api/suite/loyalty/earn', { phone, name, spent, note, birthday }, false);
export const redeemLoyaltyPoints = (phone: string, points: number, note?: string) =>
  postJson<{ discountAmount: number; remainingPoints: number }>('/api/suite/loyalty/redeem', { phone, points, note });
export const grantBirthdayBonus = (phone: string) =>
  postJson<{ bonusPoints: number; message: string }>('/api/suite/loyalty/birthday-bonus', { phone });

// Inventory & Suppliers
export const saveInventoryItem = (item: Partial<SuiteInventoryItem>) => postJson('/api/suite/inventory', item);
export const deleteInventoryItem = (id: string) => delJson(`/api/suite/inventory/${encodeURIComponent(id)}`);
export const adjustInventoryWaste = (id: string, wasteQty: number) =>
  postJson('/api/suite/inventory/waste', { id, wasteQty });
export const saveSuiteRecipe = (recipe: Partial<SuiteRecipe>) => postJson('/api/suite/recipes', recipe);
export const consumeInventoryForItems = (items: { productId: string; qty: number }[]) =>
  postJson('/api/suite/inventory/consume', { items });
export const saveSuiteSupplier = (supplier: Partial<SuiteSupplier>) => postJson('/api/suite/suppliers', supplier);
export const createPurchaseInvoice = (payload: {
  supplierId: string;
  items: { inventoryId: string; name: string; qty: number; unitCost: number }[];
  paid: number;
  notes?: string;
  date?: string;
}) => postJson('/api/suite/purchases', payload);

// HR & Attendance
export const saveSuiteEmployee = (emp: Partial<SuiteEmployee>) => postJson('/api/suite/employees', emp);
export const deleteSuiteEmployee = (id: string) => delJson(`/api/suite/employees/${encodeURIComponent(id)}`);
export const clockEmployee = (employeeId: string, action: 'in' | 'out', overtimeEgp?: number, deductionEgp?: number) =>
  postJson('/api/suite/attendance/clock', { employeeId, action, overtimeEgp, deductionEgp });

// Branches
export const saveSuiteBranch = (branch: Partial<SuiteBranch>) => postJson('/api/suite/branches', branch);
export const deleteSuiteBranch = (id: string) => delJson(`/api/suite/branches/${encodeURIComponent(id)}`);

// Reservations
export const createSuiteReservation = (payload: Partial<SuiteReservation>) =>
  postJson<{ reservation: SuiteReservation }>('/api/suite/reservations', payload, false);
export const updateSuiteReservationStatus = (id: string, status: SuiteReservation['status'], whatsappReminded?: boolean) =>
  postJson('/api/suite/reservations/status', { id, status, whatsappReminded });

// Reviews
export const submitSuiteReview = (payload: {
  orderId?: string;
  invoiceNumber?: string;
  customerName?: string;
  customerPhone?: string;
  foodRating: number;
  serviceRating: number;
  speedRating: number;
  note?: string;
  branchId?: string;
}) => postJson('/api/suite/reviews', payload, false);

// QR Table Order & Online Order -> Direct into pos_orders (Hall Cashier / Delivery Cashier / KDS)
export const submitPublicPosOrder = (payload: {
  type: 'hall' | 'delivery';
  tableCode?: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  paymentMethod?: 'cash' | 'visa' | 'fawry' | 'wallet';
  couponCode?: string;
  loyaltyPointsUsed?: number;
  notes?: string;
  branchId?: string;
  items: {
    productId: string;
    name: string;
    price: number;
    qty: number;
    note?: string;
    extras?: { extraId: string; name: string; price: number; qty: number }[];
  }[];
}) =>
  postJson<{
    order: any;
    trackingCode: string;
    etaMinutes: number;
    addedToExisting?: boolean;
  }>('/api/suite/public-order', payload, false);

export async function trackPublicOrder(code: string): Promise<{ ok: boolean; order?: any; error?: string }> {
  try {
    const res = await fetch(`/api/suite/track/${encodeURIComponent(code.trim())}`);
    const parsed = await safeReadJson<{ ok?: boolean; order?: any; error?: string }>(res);
    if (!parsed.parsed) return { ok: false, error: parsed.error };
    if (!res.ok || parsed.data.ok === false) return { ok: false, error: parsed.data.error || 'الطلب غير موجود' };
    return { ok: true, order: parsed.data.order };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

// Installments
export const createCreditInstallment = (payload: {
  orderId?: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone?: string;
  total: number;
  paidToday: number;
  dueDate?: string;
}) => postJson('/api/suite/installments', payload);
export const markInstallmentPaid = (id: string) => postJson('/api/suite/installments/pay', { id });

// Settings, WhatsApp Daily Report, Backups
export const saveSuiteSettings = (settings: Partial<SuiteSettings>) => postJson('/api/suite/settings', settings);
export const runManualBackup = () => postJson('/api/suite/backups/run', {});
export const fetchDailyWhatsappReport = () =>
  postJson<{ text: string; phone: string; stats: any }>('/api/suite/reports/whatsapp-daily', {});

// Helper: WhatsApp link normalized for Egypt (+20)
export function normalizeEgyptPhone(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('20')) return digits;
  if (digits.startsWith('0')) return '2' + digits;
  return digits;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const normalized = normalizeEgyptPhone(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

// Helper: safe Web Audio chime for new orders on KDS & Cashier
export function playOrderChime(kind: 'new' | 'ready' = 'new'): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const freqs = kind === 'new' ? [523.25, 659.25, 783.99] : [659.25, 880];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.26);
    });
  } catch {
    // Autoplay blocked or unsupported
  }
}

// Helper: build QR URL for a table
export function getTableQrUrl(tableCode: string, baseUrl?: string): string {
  const base = (baseUrl || 'https://alnimr-restaurant.pages.dev').replace(/\/+$/, '');
  return `${base}/menu?table=${encodeURIComponent(tableCode)}`;
}

export function getReviewUrl(invoiceNumber: string): string {
  return `${getOrigin()}/review?order=${encodeURIComponent(invoiceNumber)}`;
}

// Safe hidden-iframe print helper (avoids window.open popup blocking inside iframes)
export function printElementInIframe(elementId: string, pageSize: '80mm auto' | 'A4' = 'A4'): void {
  const el = document.getElementById(elementId);
  if (!el) {
    window.print();
    return;
  }
  const existing = document.getElementById('suite-print-iframe');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'suite-print-iframe';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    window.print();
    return;
  }
  doc.documentElement.lang = 'ar';
  doc.documentElement.dir = 'rtl';
  const style = doc.createElement('style');
  style.textContent = `
    @page { size: ${pageSize}; margin: 8mm; }
    * { box-sizing: border-box; }
    body { font-family: Tahoma, Arial, sans-serif; color: #000; background: #fff; margin: 0; padding: 8px; direction: rtl; }
    .qr-card-page { page-break-after: always; display: flex; flex-direction: column; align-items: center; justify-content: center; border: 3px solid #0D0C0B; border-radius: 16px; padding: 28px; margin: 12px auto; max-width: 480px; text-align: center; }
    .qr-card-page:last-child { page-break-after: auto; }
    canvas { max-width: 240px; height: auto; }
  `;
  doc.head.appendChild(style);
  doc.body.innerHTML = '';

  const clone = el.cloneNode(true) as HTMLElement;
  const srcCanvases = el.querySelectorAll('canvas');
  const dstCanvases = clone.querySelectorAll('canvas');
  srcCanvases.forEach((src, i) => {
    const dst = dstCanvases[i];
    if (!dst) return;
    const ctx = dst.getContext('2d');
    if (ctx) {
      dst.width = src.width;
      dst.height = src.height;
      ctx.drawImage(src, 0, 0);
    }
  });
  doc.body.appendChild(clone);

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.print();
    } finally {
      setTimeout(() => iframe.remove(), 1200);
    }
  }, 200);
}
