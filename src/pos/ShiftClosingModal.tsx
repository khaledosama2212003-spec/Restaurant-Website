import { useMemo, useState } from 'react';
import { CheckCircle2, Lock, X } from 'lucide-react';
import { formatEgp } from '../data/restaurant';
import { PosOrder, PosShiftClosing, PosVoidLog } from './posTypes';

interface ShiftClosingModalProps {
  cashierUid: string;
  cashierName: string;
  cashierRole: string;
  orders: PosOrder[];
  voidLogs: PosVoidLog[];
  holdsCount: number;
  shiftOpenedAt?: string;
  onClose: () => void;
  onConfirmClose: (closing: PosShiftClosing) => Promise<{ ok: boolean; error?: string }>;
}

export default function ShiftClosingModal({
  cashierUid,
  cashierName,
  cashierRole,
  orders,
  voidLogs,
  holdsCount,
  shiftOpenedAt,
  onClose,
  onConfirmClose,
}: ShiftClosingModalProps) {
  const [actualCashInput, setActualCashInput] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const today = new Date().toISOString().slice(0, 10);

  const ROLE_LABELS: Record<string, string> = {
    admin: 'إدارة',
    owner: 'المالك',
    cashier: 'كاشير',
    hall_cashier: 'كاشير صالة',
    delivery_cashier: 'كاشير دليفري',
    delivery: 'مندوب',
  };

  const summary = useMemo(() => {
    const myTodayOrders = orders.filter(
      (o) =>
        o.cashierUid === cashierUid &&
        (o.openedAt || '').slice(0, 10) === today &&
        o.status !== 'voided'
    );

    const hallOrdersCount = myTodayOrders.filter((o) => o.type === 'hall').length;
    const deliveryOrdersCount = myTodayOrders.filter((o) => o.type === 'delivery').length;

    let cashSales = 0;
    let visaSales = 0;
    let walletSales = 0;
    let creditSales = 0;
    let discountsTotal = 0;
    let commissionTotal = 0;
    let extrasTotal = 0;
    const itemsMap = new Map<string, { name: string; qty: number; total: number }>();
    const extrasMap = new Map<string, { name: string; count: number; total: number }>();

    for (const o of myTodayOrders) {
      discountsTotal += Number(o.discountAmount) || 0;
      commissionTotal += Number(o.commissionAmount) || 0;
      for (const p of o.payments || []) {
        const amt = Number(p.amount) || 0;
        if (p.method === 'cash') cashSales += amt;
        else if (p.method === 'visa') visaSales += amt;
        else if (p.method === 'wallet') walletSales += amt;
        else if (p.method === 'credit') creditSales += amt;
      }
      for (const it of o.items || []) {
        if (it.voided) continue;
        const cur = itemsMap.get(it.name) || { name: it.name, qty: 0, total: 0 };
        cur.qty += Number(it.qty) || 1;
        cur.total += (Number(it.price) || 0) * (Number(it.qty) || 1);
        itemsMap.set(it.name, cur);
        for (const ex of it.extras || []) {
          const exCount = (Number(ex.qty) || 1) * (Number(it.qty) || 1);
          const exLineTotal = (Number(ex.price) || 0) * exCount;
          extrasTotal += exLineTotal;
          const exCur = extrasMap.get(ex.name) || { name: ex.name, count: 0, total: 0 };
          exCur.count += exCount;
          exCur.total += exLineTotal;
          extrasMap.set(ex.name, exCur);
        }
      }
    }

    const totalSales = Math.round((cashSales + visaSales + walletSales + creditSales) * 100) / 100;
    const voidsTotal = voidLogs
      .filter((v) => v.cashierUid === cashierUid && (v.createdAt || '').slice(0, 10) === today)
      .reduce((s, v) => s + (Number(v.total) || 0), 0);
    const netTotal = Math.max(0, Math.round((totalSales - commissionTotal) * 100) / 100);
    const expectedCash = Math.round(cashSales * 100) / 100;

    return {
      hallOrdersCount,
      deliveryOrdersCount,
      cashSales,
      visaSales,
      walletSales,
      creditSales,
      totalSales,
      discountsTotal,
      voidsTotal,
      extrasTotal: Math.round(extrasTotal * 100) / 100,
      commissionTotal,
      netTotal,
      expectedCash,
      itemsBreakdown: Array.from(itemsMap.values()),
      extrasBreakdown: Array.from(extrasMap.values()),
    };
  }, [orders, voidLogs, cashierUid, today]);

  const actualCash = Number(actualCashInput || 0);
  const variance = Math.round((actualCash - summary.expectedCash) * 100) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (actualCashInput.trim() === '' || Number.isNaN(actualCash) || actualCash < 0) {
      setErr('يرجى إدخال المبلغ النقدي المسلّم فعلياً.');
      return;
    }
    setSaving(true);
    const { extrasTotal: _ext, ...closingPayload } = summary;
    void _ext;
    const closing: PosShiftClosing = {
      id: `cls_${Date.now()}`,
      shiftNumber: `S-${today.replace(/-/g, '')}-${String(Date.now()).slice(-3)}`,
      cashierUid,
      cashierName,
      cashierRole,
      date: today,
      openedAt: shiftOpenedAt || `${today}T08:00:00.000Z`,
      closedAt: new Date().toISOString(),
      ...closingPayload,
      holdsCount,
      actualCash,
      variance,
      notes: notes.trim(),
      locked: true,
    };
    const res = await onConfirmClose(closing);
    setSaving(false);
    if (!res.ok) {
      setErr(res.error || 'تعذر حفظ التقفيلة.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-[#FFFDF9] text-[#12100E] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#12100E]/10 bg-[#0D0C0B] px-5 py-3.5 text-[#FAF6EE]">
          <div className="flex items-center gap-2">
            <Lock className="h-4.5 w-4.5 text-[#D4A43A]" />
            <h3 className="text-sm font-black">
              تقفيلة اليوم — {cashierName} ({ROLE_LABELS[cashierRole] || cashierRole})
            </h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/70 hover:bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#FAF6EE] p-3">
              <p className="text-[#12100E]/60">أوردرات الصالة</p>
              <p className="font-mono-num text-lg font-black">{summary.hallOrdersCount}</p>
            </div>
            <div className="rounded-xl bg-[#FAF6EE] p-3">
              <p className="text-[#12100E]/60">أوردرات الدليفري</p>
              <p className="font-mono-num text-lg font-black">{summary.deliveryOrdersCount}</p>
            </div>
            <div className="rounded-xl bg-[#FAF6EE] p-3">
              <p className="text-[#12100E]/60">كاش</p>
              <p className="font-mono-num font-black text-[#1B6B3A]">{formatEgp(summary.cashSales, 'ar')}</p>
            </div>
            <div className="rounded-xl bg-[#FAF6EE] p-3">
              <p className="text-[#12100E]/60">فيزا</p>
              <p className="font-mono-num font-black">{formatEgp(summary.visaSales, 'ar')}</p>
            </div>
            <div className="rounded-xl bg-[#FAF6EE] p-3">
              <p className="text-[#12100E]/60">محفظة إلكترونية</p>
              <p className="font-mono-num font-black">{formatEgp(summary.walletSales, 'ar')}</p>
            </div>
            <div className="rounded-xl bg-[#FAF6EE] p-3">
              <p className="text-[#12100E]/60">آجل</p>
              <p className="font-mono-num font-black">{formatEgp(summary.creditSales, 'ar')}</p>
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl border border-[#12100E]/10 bg-white p-3.5 text-xs">
            <div className="flex justify-between"><span>عدد الأوردرات الكلي</span><strong className="font-mono-num">{summary.hallOrdersCount + summary.deliveryOrdersCount} أوردر</strong></div>
            <div className="flex justify-between"><span>إجمالي المبيعات</span><strong className="font-mono-num">{formatEgp(summary.totalSales, 'ar')}</strong></div>
            <div className="flex justify-between text-[#9C6F14]"><span>إجمالي الإضافات (Extras)</span><strong className="font-mono-num">{formatEgp(summary.extrasTotal, 'ar')}</strong></div>
            <div className="flex justify-between text-amber-700"><span>إجمالي الخصومات</span><strong className="font-mono-num">-{formatEgp(summary.discountsTotal, 'ar')}</strong></div>
            <div className="flex justify-between text-[#9E1C22]"><span>إجمالي الفويد</span><strong className="font-mono-num">{formatEgp(summary.voidsTotal, 'ar')}</strong></div>
            <div className="flex justify-between"><span>عدد عمليات الهولد</span><strong className="font-mono-num">{holdsCount}</strong></div>
            <div className="flex justify-between"><span>نسبة المطعم (دليفري)</span><strong className="font-mono-num">{formatEgp(summary.commissionTotal, 'ar')}</strong></div>
            <div className="flex justify-between"><span>الصافي بعد النسبة</span><strong className="font-mono-num text-[#1B6B3A]">{formatEgp(summary.netTotal, 'ar')}</strong></div>
            <div className="flex justify-between border-t border-[#12100E]/10 pt-1.5 text-sm font-black">
              <span>الكاش المفروض تسليمه</span>
              <span className="font-mono-num text-[#1B6B3A]">{formatEgp(summary.expectedCash, 'ar')}</span>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-black">المبلغ النقدي المسلّم فعلياً (ج.م) *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={actualCashInput}
              onChange={(e) => setActualCashInput(e.target.value)}
              placeholder="0"
              className="gb-input font-mono-num text-lg font-black"
            />
          </div>

          {actualCashInput.trim() !== '' && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-center text-sm font-black ${
                variance === 0
                  ? 'border-green-300 bg-green-50 text-green-800'
                  : variance > 0
                  ? 'border-blue-300 bg-blue-50 text-blue-800'
                  : 'border-red-300 bg-red-50 text-red-800'
              }`}
            >
              {variance === 0
                ? 'مطابق تماماً ✓ (0 ج.م)'
                : variance > 0
                ? `زيادة: +${formatEgp(variance, 'ar')}`
                : `عجز: ${formatEgp(variance, 'ar')}`}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold">ملاحظات التقفيلة (اختياري)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="gb-input"
              placeholder="أي ملاحظات أو توضيحات حول العجز/الزيادة..."
            />
          </div>

          {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-[#9E1C22]">{err}</p>}

          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
            تنبيه: بعد تأكيد التقفيلة سيتم قفل إنشاء أوردرات جديدة حتى تقوم الإدارة بفتح شيفت جديد، ولا يمكن تعديل التقفيلة إلا بباسورد الأدمن.
          </p>

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] py-3 text-sm font-black text-[#D4A43A] disabled:opacity-60"
          >
            <CheckCircle2 className="h-4.5 w-4.5" />
            <span>{saving ? 'جاري الحفظ...' : 'تأكيد وحفظ التقفيلة وطباعتها'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
