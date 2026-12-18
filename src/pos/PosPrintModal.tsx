import { useEffect, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { FileDown, FileSpreadsheet, MessageCircle, Printer, X } from 'lucide-react';
import { BRAND_LOGO, formatEgp } from '../data/restaurant';
import { PosOrder, PosShiftClosing, PosVoidLog } from './posTypes';
import { calcItemTotal, exportRowsToExcel, formatShortTimer } from './posApi';
import { buildWhatsAppLink, fetchSuitePublic, getReviewUrl } from '../suite/suiteApi';
import { fetchDbSettings } from '../utils/settingsApi';

export interface PosVoidReportPayload {
  date: string;
  cashierLabel: string;
  voids: PosVoidLog[];
  totalLoss: number;
}

interface PosPrintModalProps {
  order?: PosOrder | null;
  closing?: PosShiftClosing | null;
  voidReport?: PosVoidReportPayload | null;
  restaurantName: string;
  logoUrl?: string;
  instapayHandle?: string;
  vodafoneCashNumber?: string;
  onClose: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'إدارة',
  owner: 'المالك',
  cashier: 'كاشير',
  hall_cashier: 'كاشير صالة',
  delivery_cashier: 'كاشير دليفري',
  delivery: 'مندوب',
};

const PAY_LABELS: Record<string, string> = {
  cash: 'كاش',
  visa: 'فيزا',
  wallet: 'محفظة إلكترونية',
  credit: 'آجل',
};

export default function PosPrintModal({
  order,
  closing,
  voidReport,
  restaurantName,
  logoUrl,
  instapayHandle,
  vodafoneCashNumber,
  onClose,
}: PosPrintModalProps) {
  const [paperSize, setPaperSize] = useState<'80mm' | 'a4'>('80mm');
  const [payCfg, setPayCfg] = useState<{ instapay: string; vodafone: string }>({
    instapay: instapayHandle || 'alnimr@instapay',
    vodafone: vodafoneCashNumber || '01034285561',
  });
  const [liveBrand, setLiveBrand] = useState<{
    name: string;
    logo: string;
    address: string;
    phone: string;
  }>({
    name: restaurantName,
    logo: logoUrl || '',
    address: '',
    phone: '',
  });

  useEffect(() => {
    let cancelled = false;
    void fetchDbSettings().then((res) => {
      if (cancelled || !res.ok || !res.settings) return;
      const s = res.settings;
      setLiveBrand({
        name: s.restaurant_name || restaurantName,
        logo: s.logo_url || logoUrl || '',
        address: s.restaurant_address || '',
        phone: s.restaurant_phone || s.whatsapp_number || '',
      });
      if (!instapayHandle && s.instapay_handle) {
        setPayCfg((p) => ({ ...p, instapay: s.instapay_handle || p.instapay }));
      }
      if (!vodafoneCashNumber && s.vodafone_cash_number) {
        setPayCfg((p) => ({ ...p, vodafone: s.vodafone_cash_number || p.vodafone }));
      }
    });
    if (!(instapayHandle && vodafoneCashNumber) && order) {
      void fetchSuitePublic().then((res) => {
        if (cancelled || !res.ok || !res.data?.settings) return;
        setPayCfg({
          instapay: instapayHandle || res.data.settings.instapayHandle || 'alnimr@instapay',
          vodafone: vodafoneCashNumber || res.data.settings.vodafoneCashNumber || '01034285561',
        });
      });
    }
    return () => {
      cancelled = true;
    };
  }, [order, restaurantName, logoUrl, instapayHandle, vodafoneCashNumber]);

  if (!order && !closing && !voidReport) return null;

  const handlePrint = () => {
    const area = document.getElementById('pos-printable-sheet');
    if (!area) {
      window.print();
      return;
    }
    const widthCss = paperSize === '80mm' ? '80mm' : '210mm';
    const pageSize = paperSize === '80mm' ? '80mm auto' : 'A4';
    const pageMargin = paperSize === '80mm' ? '2mm' : '12mm';
    const bodyPadding = paperSize === '80mm' ? '4px' : '16px';

    const existing = document.getElementById('pos-print-iframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'pos-print-iframe';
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

    const styleEl = doc.createElement('style');
    styleEl.textContent = `
      @page { size: ${pageSize}; margin: ${pageMargin}; }
      * { box-sizing: border-box; }
      body { font-family: Tahoma, Arial, sans-serif; color: #000; background: #fff; margin: 0; padding: ${bodyPadding}; width: ${widthCss}; direction: rtl; }
      table { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 11px; }
      th, td { border-bottom: 1px dashed #999; padding: 3px 2px; text-align: right; }
      .font-mono-num, .mono { font-family: monospace; direction: ltr; }
      .text-center { text-align: center; }
      .font-bold, .font-black { font-weight: bold; }
      .flex { display: flex; }
      .justify-between { justify-content: space-between; }
      .grid { display: grid; }
      .grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .gap-4 { gap: 16px; }
      .border-b { border-bottom: 1px dashed #000; }
      .border-t { border-top: 1px dashed #000; }
      .line-through { text-decoration: line-through; }
      .opacity-55 { opacity: 0.55; }
      .py-2 { padding-top: 6px; padding-bottom: 6px; }
      .pb-2 { padding-bottom: 6px; }
      .pt-2 { padding-top: 6px; }
      .pt-1 { padding-top: 4px; }
      .mt-4 { margin-top: 14px; }
      .mx-auto { margin-left: auto; margin-right: auto; }
      img { max-width: 56px; max-height: 56px; border-radius: 50%; object-fit: cover; display: block; margin: 0 auto 4px; }
      @media print { .no-print { display: none; } }
    `;
    doc.head.appendChild(styleEl);

    doc.body.innerHTML = '';
    const cloned = area.cloneNode(true) as HTMLElement;
    // Copy QRCode canvas bitmap since cloneNode doesn't preserve drawn canvas pixels
    const srcCanvases = area.querySelectorAll('canvas');
    const dstCanvases = cloned.querySelectorAll('canvas');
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
    doc.body.appendChild(cloned);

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
  };

  const handleExportClosingExcel = () => {
    if (!closing) return;
    const rows = [
      { البند: 'رقم الشيفت', القيمة: closing.shiftNumber },
      { البند: 'الكاشير', القيمة: closing.cashierName },
      { البند: 'الدور', القيمة: ROLE_LABELS[closing.cashierRole] || closing.cashierRole },
      { البند: 'التاريخ', القيمة: closing.date },
      { البند: 'أوردرات الصالة', القيمة: closing.hallOrdersCount },
      { البند: 'أوردرات الدليفري', القيمة: closing.deliveryOrdersCount },
      { البند: 'مبيعات كاش', القيمة: closing.cashSales },
      { البند: 'مبيعات فيزا', القيمة: closing.visaSales },
      { البند: 'مبيعات محفظة', القيمة: closing.walletSales },
      { البند: 'مبيعات آجل', القيمة: closing.creditSales },
      { البند: 'إجمالي المبيعات', القيمة: closing.totalSales },
      { البند: 'إجمالي الخصومات', القيمة: closing.discountsTotal },
      { البند: 'إجمالي الفويد', القيمة: closing.voidsTotal },
      { البند: 'نسبة المطعم (دليفري)', القيمة: closing.commissionTotal },
      { البند: 'الصافي', القيمة: closing.netTotal },
      { البند: 'الكاش المتوقع', القيمة: closing.expectedCash },
      { البند: 'الكاش الفعلي', القيمة: closing.actualCash },
      { البند: 'العجز / الزيادة', القيمة: closing.variance },
    ];
    exportRowsToExcel(`closing-${closing.shiftNumber}-${closing.date}.xlsx`, 'تقفيلة الكاشير', rows);
  };

  const paidTotal = order ? (order.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0) : 0;
  const changeTotal = order ? (order.payments || []).reduce((s, p) => s + (Number(p.changeAmount) || 0), 0) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[#FFFDF9] text-[#12100E] shadow-2xl">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#12100E]/10 bg-[#0D0C0B] px-4 py-3 text-[#FAF6EE]">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-[#D4A43A]" />
            <span className="text-sm font-black">
              {voidReport ? 'معاينة وطباعة تقرير الفويد' : closing ? 'معاينة وطباعة تقفيلة الكاشير' : 'معاينة وطباعة الفاتورة'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaperSize('80mm')}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                paperSize === '80mm' ? 'bg-[#D4A43A] text-[#0D0C0B]' : 'bg-white/10 text-white'
              }`}
            >
              حراري 80مم
            </button>
            <button
              type="button"
              onClick={() => setPaperSize('a4')}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                paperSize === 'a4' ? 'bg-[#D4A43A] text-[#0D0C0B]' : 'bg-white/10 text-white'
              }`}
            >
              A4
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4A43A] px-4 py-2 text-sm font-black text-[#0D0C0B]"
            >
              <Printer className="h-4 w-4" />
              طباعة
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-2 text-xs font-bold text-white"
            >
              <FileDown className="h-3.5 w-3.5" />
              تحميل PDF
            </button>
            {closing && (
              <button
                type="button"
                onClick={handleExportClosingExcel}
                className="inline-flex items-center gap-1 rounded-lg bg-[#1B6B3A] px-2.5 py-1.5 text-xs font-bold text-white"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Preview Canvas */}
        <div className="flex-1 overflow-y-auto bg-[#EDE6D8] p-4">
          <div
            id="pos-printable-sheet"
            dir="rtl"
            className={`mx-auto rounded-lg bg-white p-4 text-black shadow-md ${
              paperSize === '80mm' ? 'w-full max-w-[300px] text-[11px]' : 'w-full max-w-[680px] text-xs'
            }`}
          >
            {/* Brand Header */}
            <div className="border-b border-dashed border-black pb-2 text-center">
              <img
                src={liveBrand.logo || logoUrl || BRAND_LOGO}
                alt={liveBrand.name || restaurantName}
                className="mx-auto mb-1 h-12 w-12 rounded-full border border-black/20 object-cover"
              />
              <p className="text-sm font-black">{liveBrand.name || restaurantName}</p>
              {liveBrand.address && <p className="text-[10px] text-neutral-700">{liveBrand.address}</p>}
              {liveBrand.phone && <p className="font-mono-num text-[10px] text-neutral-700">{liveBrand.phone}</p>}
              <p className="font-bold">
                {voidReport
                  ? 'تقرير الفويد'
                  : closing
                  ? 'تقفيلة كاشير'
                  : order?.type === 'hall'
                  ? 'فاتورة صالة'
                  : 'فاتورة دليفري'}
              </p>
            </div>

            {order && (
              <>
                <div className="space-y-0.5 border-b border-dashed border-black py-2">
                  <div className="flex justify-between">
                    <span>رقم الفاتورة:</span>
                    <strong className="font-mono-num">{order.invoiceNumber}</strong>
                  </div>
                  {order.tableCode && (
                    <div className="flex justify-between">
                      <span>الطاولة:</span>
                      <strong>{order.tableCode} {order.tableName ? `(${order.tableName})` : ''}</strong>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>الكاشير:</span>
                    <strong>{order.cashierName}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>وقت الفتح:</span>
                    <span className="font-mono-num">
                      {new Date(order.openedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  {order.closedAt && (
                    <div className="flex justify-between">
                      <span>وقت الإغلاق:</span>
                      <span className="font-mono-num">
                        {new Date(order.closedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>مدة الجلوس:</span>
                    <span className="font-mono-num">
                      {formatShortTimer(order.openedAt, order.closedAt ? new Date(order.closedAt).getTime() : Date.now())}
                    </span>
                  </div>
                  {order.customerName && (
                    <div className="flex justify-between">
                      <span>العميل:</span>
                      <strong>{order.customerName}</strong>
                    </div>
                  )}
                  {order.customerPhone && (
                    <div className="flex justify-between">
                      <span>الموبايل:</span>
                      <span className="font-mono-num">{order.customerPhone}</span>
                    </div>
                  )}
                  {order.customerAddress && (
                    <div>
                      <span>العنوان: </span>
                      <span>{order.customerAddress}</span>
                    </div>
                  )}
                </div>

                {/* Items */}
                <div className="border-b border-dashed border-black py-2">
                  <div className="mb-1 flex justify-between font-black">
                    <span>الصنف</span>
                    <span>الإجمالي</span>
                  </div>
                  <div className="space-y-1.5">
                    {order.items.map((item) => (
                      <div key={item.lineId} className={item.voided ? 'line-through opacity-55' : ''}>
                        <div className="flex justify-between font-bold">
                          <span>
                            {item.qty}× {item.name}
                            {item.voided ? ` (VOID - ${item.voidReason || ''})` : ''}
                            {item.hold?.active ? ' [HOLD]' : ''}
                          </span>
                          <span className="font-mono-num">{formatEgp(calcItemTotal(item), 'ar')}</span>
                        </div>
                        {item.extras && item.extras.length > 0 && (
                          <p className="text-[10px] text-neutral-600">
                            اكسترا: {item.extras.map((e) => `${e.name}${e.price > 0 ? ` +${e.price}ج` : ''}${e.qty > 1 ? ` ×${e.qty}` : ''}`).join(' - ')}
                          </p>
                        )}
                        {item.note && <p className="text-[10px] text-neutral-600">ملاحظة: {item.note}</p>}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Totals */}
                <div className="space-y-0.5 border-b border-dashed border-black py-2">
                  <div className="flex justify-between">
                    <span>المجموع الفرعي:</span>
                    <span className="font-mono-num">{formatEgp(order.subtotal, 'ar')}</span>
                  </div>
                  {order.discountAmount > 0 && (
                    <div className="flex justify-between font-bold">
                      <span>
                        خصم {order.discount?.type === 'percent' ? `${order.discount.value}%` : `${order.discount?.value}ج`} ({order.discount?.byName}):
                      </span>
                      <span className="font-mono-num">-{formatEgp(order.discountAmount, 'ar')}</span>
                    </div>
                  )}
                  {order.servicePercent > 0 && (
                    <div className="flex justify-between">
                      <span>الخدمة ({order.servicePercent}%):</span>
                      <span className="font-mono-num">{formatEgp(order.serviceAmount, 'ar')}</span>
                    </div>
                  )}
                  {order.taxPercent > 0 && (
                    <div className="flex justify-between">
                      <span>الضريبة ({order.taxPercent}%):</span>
                      <span className="font-mono-num">{formatEgp(order.taxAmount, 'ar')}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-black pt-1 text-sm font-black">
                    <span>الإجمالي النهائي:</span>
                    <span className="font-mono-num">{formatEgp(order.total, 'ar')}</span>
                  </div>
                  {order.type === 'delivery' && (
                    <>
                      <div className="flex justify-between pt-0.5 text-[10px] font-bold">
                        <span>نسبة المطعم:</span>
                        <span className="font-mono-num">{formatEgp(order.commissionAmount, 'ar')}</span>
                      </div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <span>الصافي بعد النسبة:</span>
                        <span className="font-mono-num">{formatEgp(order.netAmount, 'ar')}</span>
                      </div>
                    </>
                  )}
                  {paidTotal > 0 && (
                    <>
                      <div className="flex justify-between pt-0.5">
                        <span>المدفوع:</span>
                        <span className="font-mono-num">{formatEgp(paidTotal, 'ar')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>الباقي:</span>
                        <span className="font-mono-num">{formatEgp(changeTotal, 'ar')}</span>
                      </div>
                    </>
                  )}
                  {order.payments && order.payments.length > 0 && (
                    <div className="pt-1 text-[10px]">
                      <span>طرق الدفع: </span>
                      {order.payments.map((p) => `${PAY_LABELS[p.method] || p.method} (${p.amount}ج)`).join(' + ')}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 pt-2 text-center">
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <div className="inline-block rounded border border-black/20 p-1">
                      <QRCodeCanvas
                        value={`upi://pay?pa=${encodeURIComponent(payCfg.instapay)}&am=${order.total}&cu=EGP&tn=${encodeURIComponent(order.invoiceNumber)}`}
                        size={68}
                      />
                      <p className="mt-0.5 text-[8px] font-bold">إنستاباي: {payCfg.instapay}</p>
                      <p className="font-mono-num text-[7px] text-neutral-700">فودافون كاش: {payCfg.vodafone}</p>
                    </div>
                    <div className="inline-block rounded border border-black/20 p-1">
                      <QRCodeCanvas value={getReviewUrl(order.invoiceNumber)} size={68} />
                      <p className="mt-0.5 text-[8px] font-bold">قيّم تجربتك</p>
                    </div>
                  </div>
                  {order.customerPhone && (
                    <div className="no-print flex flex-wrap justify-center gap-2 pt-2">
                      <a
                        href={buildWhatsAppLink(
                          order.customerPhone,
                          `فاتورة ${liveBrand.name || restaurantName} رقم ${order.invoiceNumber}\nالإجمالي: ${order.total}ج\nشكراً لزيارتك!\nقيّم تجربتك معانا: ${getReviewUrl(order.invoiceNumber)}`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1B6B3A] px-3 py-1.5 text-[10px] font-black text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" /> إرسال الفاتورة + التقييم واتساب
                      </a>
                    </div>
                  )}
                </div>
              </>
            )}

            {closing && (
              <>
                <div className="space-y-0.5 border-b border-dashed border-black py-2">
                  <div className="flex justify-between"><span>رقم الشيفت:</span><strong className="font-mono-num">{closing.shiftNumber}</strong></div>
                  <div className="flex justify-between"><span>الكاشير:</span><strong>{closing.cashierName}</strong></div>
                  <div className="flex justify-between"><span>الدور:</span><strong>{ROLE_LABELS[closing.cashierRole] || closing.cashierRole}</strong></div>
                  <div className="flex justify-between"><span>التاريخ:</span><span className="font-mono-num">{closing.date}</span></div>
                  <div className="flex justify-between"><span>وقت الفتح:</span><span className="font-mono-num">{new Date(closing.openedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span></div>
                  <div className="flex justify-between"><span>وقت التقفيل:</span><span className="font-mono-num">{new Date(closing.closedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span></div>
                  <div className="flex justify-between"><span>أوردرات صالة / دليفري:</span><strong className="font-mono-num">{closing.hallOrdersCount} / {closing.deliveryOrdersCount}</strong></div>
                </div>

                <div className="border-b border-dashed border-black py-2">
                  <p className="mb-1 font-black">الأصناف المباعة:</p>
                  <table>
                    <thead>
                      <tr><th>الصنف</th><th>الكمية</th><th>الإجمالي</th></tr>
                    </thead>
                    <tbody>
                      {closing.itemsBreakdown.length === 0 ? (
                        <tr><td colSpan={3} className="text-center">لا توجد أصناف</td></tr>
                      ) : (
                        closing.itemsBreakdown.map((it, idx) => (
                          <tr key={idx}><td>{it.name}</td><td className="mono">{it.qty}</td><td className="mono">{formatEgp(it.total, 'ar')}</td></tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {closing.extrasBreakdown.length > 0 && (
                  <div className="border-b border-dashed border-black py-2">
                    <p className="mb-1 font-black">الإضافات (Extras):</p>
                    <table>
                      <thead><tr><th>الإضافة</th><th>العدد</th><th>الإجمالي</th></tr></thead>
                      <tbody>
                        {closing.extrasBreakdown.map((ex, idx) => (
                          <tr key={idx}><td>{ex.name}</td><td className="mono">{ex.count}</td><td className="mono">{formatEgp(ex.total, 'ar')}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-0.5 border-b border-dashed border-black py-2">
                  <p className="mb-1 font-black">طرق الدفع:</p>
                  <div className="flex justify-between"><span>كاش:</span><span className="font-mono-num">{formatEgp(closing.cashSales, 'ar')}</span></div>
                  <div className="flex justify-between"><span>فيزا:</span><span className="font-mono-num">{formatEgp(closing.visaSales, 'ar')}</span></div>
                  <div className="flex justify-between"><span>محفظة إلكترونية:</span><span className="font-mono-num">{formatEgp(closing.walletSales, 'ar')}</span></div>
                  <div className="flex justify-between"><span>آجل:</span><span className="font-mono-num">{formatEgp(closing.creditSales, 'ar')}</span></div>
                  <div className="flex justify-between border-t border-black pt-1 font-black">
                    <span>إجمالي المبيعات:</span>
                    <span className="font-mono-num">{formatEgp(closing.totalSales, 'ar')}</span>
                  </div>
                  <div className="flex justify-between"><span>الخصومات:</span><span className="font-mono-num">-{formatEgp(closing.discountsTotal, 'ar')}</span></div>
                  <div className="flex justify-between"><span>الفويد:</span><span className="font-mono-num">{formatEgp(closing.voidsTotal, 'ar')}</span></div>
                  <div className="flex justify-between"><span>عدد الهولد:</span><span className="font-mono-num">{closing.holdsCount}</span></div>
                  <div className="flex justify-between"><span>نسبة المطعم (دليفري):</span><span className="font-mono-num">{formatEgp(closing.commissionTotal, 'ar')}</span></div>
                  <div className="flex justify-between font-bold"><span>الصافي:</span><span className="font-mono-num">{formatEgp(closing.netTotal, 'ar')}</span></div>
                  <div className="flex justify-between border-t border-black pt-1"><span>الكاش المتوقع:</span><span className="font-mono-num">{formatEgp(closing.expectedCash, 'ar')}</span></div>
                  <div className="flex justify-between"><span>الكاش المسلّم فعلياً:</span><span className="font-mono-num">{formatEgp(closing.actualCash, 'ar')}</span></div>
                  <div className="flex justify-between font-black">
                    <span>{closing.variance >= 0 ? 'الزيادة:' : 'العجز:'}</span>
                    <span className="font-mono-num">{formatEgp(closing.variance, 'ar')}</span>
                  </div>
                </div>

                {closing.notes && <p className="py-1 text-[10px]">ملاحظات: {closing.notes}</p>}

                <div className="mt-4 grid grid-cols-2 gap-4 pt-2 text-center text-[10px] font-bold">
                  <div className="border-t border-black pt-1">توقيع الكاشير</div>
                  <div className="border-t border-black pt-1">توقيع المدير</div>
                </div>
              </>
            )}

            {voidReport && (
              <>
                <div className="space-y-0.5 border-b border-dashed border-black py-2">
                  <div className="flex justify-between"><span>التاريخ:</span><strong className="font-mono-num">{voidReport.date || 'كل الأيام'}</strong></div>
                  <div className="flex justify-between"><span>الكاشير:</span><strong>{voidReport.cashierLabel}</strong></div>
                  <div className="flex justify-between"><span>عدد عمليات الفويد:</span><strong className="font-mono-num">{voidReport.voids.length}</strong></div>
                  <div className="flex justify-between font-black"><span>إجمالي الخسارة:</span><span className="font-mono-num">{formatEgp(voidReport.totalLoss, 'ar')}</span></div>
                </div>
                <div className="border-b border-dashed border-black py-2">
                  <table>
                    <thead>
                      <tr><th>الصنف</th><th>الكاشير</th><th>السبب</th><th>المبلغ</th></tr>
                    </thead>
                    <tbody>
                      {voidReport.voids.length === 0 ? (
                        <tr><td colSpan={4} className="text-center">لا توجد عمليات فويد</td></tr>
                      ) : (
                        voidReport.voids.map((v) => (
                          <tr key={v.id}>
                            <td>{v.itemName}</td>
                            <td>{v.cashierName}</td>
                            <td>{v.reason}</td>
                            <td className="mono">{formatEgp(v.total, 'ar')}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4 pt-2 text-center text-[10px] font-bold">
                  <div className="border-t border-black pt-1">توقيع الكاشير</div>
                  <div className="border-t border-black pt-1">توقيع المدير</div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
