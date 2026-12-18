import { useState } from 'react';
import {
  Barcode,
  ChefHat,
  Flame,
  Gift,
  Moon,
  Sun,
  Tag,
} from 'lucide-react';
import { MenuItem } from '../types';
import {
  createCreditInstallment,
  lookupLoyaltyByPhone,
  redeemLoyaltyPoints,
  redeemSuiteCoupon,
  validateSuiteCoupon,
} from './suiteApi';

interface PosEnhancementsBarProps {
  darkMode: boolean;
  onToggleDark: () => void;
  menuItems: MenuItem[];
  onQuickAddItem: (item: MenuItem) => void;
  onOpenKds?: () => void;
  scope: 'hall' | 'delivery';
  currentSubtotal?: number;
  currentInvoiceNumber?: string;
  currentOrderId?: string;
  onApplyDiscount?: (amount: number, label: string) => void;
}

export function PosEnhancementsBar({
  darkMode,
  onToggleDark,
  menuItems,
  onQuickAddItem,
  onOpenKds,
  scope,
  currentSubtotal = 0,
  currentInvoiceNumber = '',
  currentOrderId = '',
  onApplyDiscount,
}: PosEnhancementsBarProps) {
  const [barcode, setBarcode] = useState('');
  const [toolMsg, setToolMsg] = useState('');
  const [openTool, setOpenTool] = useState<'none' | 'loyalty' | 'coupon' | 'installment'>('none');

  // Loyalty
  const [phone, setPhone] = useState('');
  const [acc, setAcc] = useState<{ phone: string; name: string; points: number } | null>(null);

  // Coupon
  const [couponCode, setCouponCode] = useState('');

  // Installment
  const [instName, setInstName] = useState('');
  const [instPhone, setInstPhone] = useState('');

  const bestSellers = menuItems.slice(0, 6);

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = barcode.trim().toLowerCase();
    if (!q) return;
    const match = menuItems.find(
      (m) =>
        m.id.toLowerCase() === q ||
        String((m as any).barcode || '').toLowerCase() === q ||
        m.name.toLowerCase().includes(q)
    );
    if (match) {
      onQuickAddItem(match);
      setToolMsg(`✅ تمت إضافة: ${match.name}`);
      setBarcode('');
    } else {
      setToolMsg('⚠️ الصنف / الباركود غير موجود');
    }
    setTimeout(() => setToolMsg(''), 3000);
  };

  const handleLoyaltyLookup = async () => {
    const r = await lookupLoyaltyByPhone(phone);
    if (r.ok && r.data?.account) {
      setAcc(r.data.account);
      setToolMsg(`🎁 ${r.data.account.name || 'العميل'} لديه ${r.data.account.points} نقطة`);
    } else {
      setAcc(null);
      setToolMsg('لا يوجد حساب نقاط لهذا الرقم بعد');
    }
  };

  const handleRedeem100 = async () => {
    if (!acc || acc.points < 100) {
      setToolMsg('الرصيد أقل من 100 نقطة');
      return;
    }
    const r = await redeemLoyaltyPoints(acc.phone, 100, `فاتورة ${currentInvoiceNumber}`);
    if (r.ok && r.data) {
      setAcc({ ...acc, points: r.data.remainingPoints });
      onApplyDiscount?.(r.data.discountAmount, 'استبدال 100 نقطة');
      setToolMsg(`✅ تم خصم ${r.data.discountAmount}ج — المتبقي ${r.data.remainingPoints} نقطة`);
    } else {
      setToolMsg(r.error || 'تعذر الاستبدال');
    }
  };

  const handleCouponApply = async () => {
    const code = couponCode.trim().toUpperCase();
    const r = await validateSuiteCoupon(code, currentSubtotal || 100, scope);
    if (!r.ok || !r.data) {
      setToolMsg(r.error || 'الكود غلط او منتهي');
      return;
    }
    const disc = r.data.discountAmount || 0;
    onApplyDiscount?.(disc, `كوبون ${code}`);
    void redeemSuiteCoupon(code, disc);
    setToolMsg(`✅ تم تطبيق خصم الكوبون: ${disc}ج`);
    setCouponCode('');
  };

  const handleCreateInstallment = async () => {
    if (currentSubtotal < 1000) {
      setToolMsg('التقسيط متاح للفواتير أكبر من 1000ج');
      return;
    }
    const paidToday = Math.round(currentSubtotal / 2);
    const r = await createCreditInstallment({
      orderId: currentOrderId,
      invoiceNumber: currentInvoiceNumber || '#?',
      customerName: instName || 'عميل',
      customerPhone: instPhone,
      total: currentSubtotal,
      paidToday,
    });
    if (r.ok) {
      setToolMsg(`✅ تم تقسيط الفاتورة: ${paidToday}ج اليوم + ${currentSubtotal - paidToday}ج بعد أسبوع`);
      setOpenTool('none');
    }
  };

  const barCls = darkMode
    ? 'border-[#D4A43A]/30 bg-[#171512] text-[#FAF6EE]'
    : 'border-[#12100E]/10 bg-[#FFFDF9] text-[#12100E]';

  return (
    <div dir="rtl" className={`space-y-2.5 rounded-2xl border p-3 ${barCls}`}>
      <div className="flex flex-wrap items-center gap-2">
        {/* Night / Day toggle */}
        <button
          type="button"
          onClick={onToggleDark}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3 py-2 text-xs font-black text-[#D4A43A]"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {darkMode ? 'نهاري' : 'ليلي'}
        </button>

        {/* Barcode quick scan */}
        <form onSubmit={handleBarcodeSubmit} className="flex flex-1 min-w-[180px] items-center gap-1.5">
          <Barcode className="h-4 w-4 shrink-0 text-[#9C6F14]" />
          <input
            type="text"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="اسكان باركود أو بحث سريع..."
            className="w-full rounded-xl border border-[#12100E]/15 bg-white px-3 py-1.5 text-xs font-bold text-[#12100E]"
          />
        </form>

        {/* Quick Suite Actions */}
        <button
          type="button"
          onClick={() => setOpenTool(openTool === 'loyalty' ? 'none' : 'loyalty')}
          className="inline-flex items-center gap-1 rounded-xl border border-[#D4A43A]/50 bg-[#D4A43A]/15 px-3 py-2 text-xs font-black text-[#9C6F14]"
        >
          <Gift className="h-3.5 w-3.5" /> نقاط الولاء
        </button>

        <button
          type="button"
          onClick={() => setOpenTool(openTool === 'coupon' ? 'none' : 'coupon')}
          className="inline-flex items-center gap-1 rounded-xl border border-[#1B6B3A]/35 bg-[#1B6B3A]/10 px-3 py-2 text-xs font-black text-[#1B6B3A]"
        >
          <Tag className="h-3.5 w-3.5" /> كوبون
        </button>

        {currentSubtotal >= 1000 && (
          <button
            type="button"
            onClick={() => setOpenTool(openTool === 'installment' ? 'none' : 'installment')}
            className="inline-flex items-center gap-1 rounded-xl bg-[#9E1C22] px-3 py-2 text-xs font-black text-white"
          >
            تقسيط الفاتورة
          </button>
        )}

        {onOpenKds && (
          <button
            type="button"
            onClick={onOpenKds}
            className="inline-flex items-center gap-1 rounded-xl border border-[#12100E]/20 px-3 py-2 text-xs font-black"
          >
            <ChefHat className="h-3.5 w-3.5 text-[#D4A43A]" /> المطبخ KDS
          </button>
        )}
      </div>

      {/* Best sellers quick-add row */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-black text-[#9C6F14]">
          <Flame className="h-3.5 w-3.5" /> الأكثر مبيعاً:
        </span>
        {bestSellers.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onQuickAddItem(m)}
            className="shrink-0 rounded-lg border border-[#D4A43A]/40 bg-[#FAF6EE] px-2.5 py-1 text-[11px] font-black text-[#12100E] hover:bg-[#D4A43A]"
          >
            + {m.name}
          </button>
        ))}
      </div>

      {openTool === 'loyalty' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FAF6EE] p-2.5 text-[#12100E]">
          <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="موبايل العميل 01..." className="rounded-lg border px-2.5 py-1.5 text-xs font-mono-num" />
          <button type="button" onClick={handleLoyaltyLookup} className="rounded-lg bg-[#0D0C0B] px-3 py-1.5 text-xs font-black text-[#D4A43A]">بحث</button>
          {acc && (
            <>
              <span className="text-xs font-black text-[#1B6B3A]">الرصيد: {acc.points} نقطة</span>
              <button type="button" onClick={handleRedeem100} className="rounded-lg bg-[#1B6B3A] px-3 py-1.5 text-xs font-black text-white">
                استبدال 100 نقطة = 50ج
              </button>
            </>
          )}
        </div>
      )}

      {openTool === 'coupon' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FAF6EE] p-2.5 text-[#12100E]">
          <input dir="ltr" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder="ELMOTAM10 / RAMADAN20" className="rounded-lg border px-2.5 py-1.5 text-xs font-bold uppercase" />
          <button type="button" onClick={handleCouponApply} className="rounded-lg bg-[#1B6B3A] px-3 py-1.5 text-xs font-black text-white">تطبيق الكوبون</button>
        </div>
      )}

      {openTool === 'installment' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2.5 text-[#12100E]">
          <input value={instName} onChange={(e) => setInstName(e.target.value)} placeholder="اسم العميل" className="rounded-lg border px-2.5 py-1.5 text-xs font-bold" />
          <input dir="ltr" value={instPhone} onChange={(e) => setInstPhone(e.target.value)} placeholder="01XXXXXXXXX" className="rounded-lg border px-2.5 py-1.5 text-xs font-mono-num" />
          <button type="button" onClick={handleCreateInstallment} className="rounded-lg bg-[#9E1C22] px-3 py-1.5 text-xs font-black text-white">
            تسجيل: {Math.round(currentSubtotal / 2)}ج اليوم + {currentSubtotal - Math.round(currentSubtotal / 2)}ج بعد أسبوع
          </button>
        </div>
      )}

      {toolMsg && <p className="text-xs font-black text-[#1B6B3A]">{toolMsg}</p>}
    </div>
  );
}
