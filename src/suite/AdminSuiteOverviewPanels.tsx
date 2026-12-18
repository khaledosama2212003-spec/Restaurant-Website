import { useEffect, useMemo, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import {
  AlertTriangle,
  Database,
  Gift,
  MapPin,
  MessageCircle,
  Printer,
  QrCode,
  Star,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { formatEgp } from '../data/restaurant';
import { getElapsedMinutes } from '../pos/posApi';
import { usePosData } from '../pos/usePosData';
import {
  buildWhatsAppLink,
  deleteSuiteBranch,
  fetchDailyWhatsappReport,
  fetchSuiteState,
  getTableQrUrl,
  grantBirthdayBonus,
  markInstallmentPaid,
  printElementInIframe,
  runManualBackup,
  saveSuiteBranch,
  saveSuiteSettings,
} from './suiteApi';
import { DEFAULT_SUITE_SETTINGS, SuiteSettings, SuiteState } from './suiteTypes';
import { fetchDbSettings, saveDbSettings } from '../utils/settingsApi';

function useSuiteData() {
  const [state, setState] = useState<SuiteState | null>(null);
  const refresh = async () => {
    const r = await fetchSuiteState();
    if (r.ok && r.data) setState(r.data);
  };
  useEffect(() => { refresh(); }, []);
  return { state, refresh };
}

/* ==================== 1. EXECUTIVE DASHBOARD OVERVIEW ==================== */
export function AdminDashboardSuitePanel() {
  const { state } = useSuiteData();
  const { state: pos } = usePosData(true);
  const [branchFilter, setBranchFilter] = useState('all');

  const today = new Date().toISOString().slice(0, 10);
  const todaySales = useMemo(
    () =>
      (pos.orders || [])
        .filter((o) => o.openedAt.startsWith(today) && o.status !== 'voided')
        .reduce((s, o) => s + (Number(o.total) || 0), 0),
    [pos.orders, today]
  );

  const openOrders = useMemo(
    () => (pos.orders || []).filter((o) => !['closed', 'voided', 'delivered'].includes(o.status)),
    [pos.orders]
  );
  const busyTables = useMemo(
    () => (pos.tables || []).filter((t) => t.status === 'occupied').length,
    [pos.tables]
  );
  const lowStock = useMemo(
    () => (state?.inventory || []).filter((i) => i.qty <= i.minQty && (branchFilter === 'all' || i.branchId === branchFilter)),
    [state?.inventory, branchFilter]
  );
  const lateDeliveries = useMemo(
    () =>
      (pos.orders || []).filter(
        (o) => o.type === 'delivery' && !['delivered', 'closed', 'voided'].includes(o.status) && getElapsedMinutes(o.openedAt) > 45
      ),
    [pos.orders]
  );
  const badReviews = useMemo(
    () => (state?.reviews || []).filter((r) => r.alertSent).slice(0, 3),
    [state?.reviews]
  );

  const last7Days = useMemo(() => {
    const out: { day: string; label: string; total: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const total = (pos.orders || [])
        .filter((o) => o.openedAt.startsWith(key) && o.status !== 'voided')
        .reduce((s, o) => s + (Number(o.total) || 0), 0);
      out.push({ day: key, label: d.toLocaleDateString('ar-EG', { weekday: 'short' }), total });
    }
    return out;
  }, [pos.orders]);
  const maxSale = Math.max(100, ...last7Days.map((x) => x.total));

  const last5Orders = useMemo(() => (pos.orders || []).slice(0, 5), [pos.orders]);

  return (
    <div className="space-y-5">
      {/* Multi-Branch Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <TrendingUp className="h-5 w-5 text-[#9C6F14]" /> لوحة التحكم الشاملة
        </h2>
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="gb-input !w-auto text-xs font-black">
          <option value="all">كل الفروع</option>
          {(state?.branches || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      {/* Red Live Alerts */}
      {(lowStock.length > 0 || lateDeliveries.length > 0 || badReviews.length > 0) && (
        <div className="space-y-2 rounded-2xl border-2 border-[#9E1C22] bg-red-50 p-4 text-xs font-black text-[#9E1C22]">
          <p className="flex items-center gap-2 text-sm"><AlertTriangle className="h-5 w-5" /> تنبيهات عاجلة:</p>
          {lowStock.map((it) => (
            <p key={it.id}>• {it.name} هتخلص — باقي {it.qty} {it.unit === 'kg' ? 'كيلو' : it.unit === 'piece' ? 'قطعة' : 'لتر'}</p>
          ))}
          {lateDeliveries.map((o) => (
            <p key={o.id}>• اوردر دليفري متأخر: {o.invoiceNumber} ({getElapsedMinutes(o.openedAt)} دقيقة)</p>
          ))}
          {badReviews.map((r) => (
            <p key={r.id}>• عميل مش راضي — راجع اوردر {r.invoiceNumber || r.id} (تقييم {r.avgRating} نجوم)</p>
          ))}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#D4A43A]/35 bg-[#0D0C0B] p-4 text-[#FAF6EE]">
          <p className="text-xs font-bold text-[#D4A43A]">مبيعات اليوم</p>
          <p className="mt-1 font-mono-num text-2xl font-black">{formatEgp(todaySales, 'ar')}</p>
        </div>
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
          <p className="text-xs font-bold text-[#9C6F14]">أوردرات مفتوحة</p>
          <p className="mt-1 font-mono-num text-2xl font-black">{openOrders.length}</p>
        </div>
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
          <p className="text-xs font-bold text-[#1B6B3A]">طاولات مشغولة</p>
          <p className="mt-1 font-mono-num text-2xl font-black">{busyTables} / {pos.tables.length}</p>
        </div>
        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
          <p className="text-xs font-bold text-[#9E1C22]">تنبيهات مخزون</p>
          <p className="mt-1 font-mono-num text-2xl font-black text-[#9E1C22]">{lowStock.length}</p>
        </div>
      </div>

      {/* 7-Day Sales Bar Chart */}
      <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h3 className="mb-4 text-sm font-black">رسم بياني للمبيعات آخر 7 أيام</h3>
        <div className="grid grid-cols-7 items-end gap-2 h-40">
          {last7Days.map((d) => {
            const pct = Math.max(8, Math.round((d.total / maxSale) * 100));
            return (
              <div key={d.day} className="flex flex-col items-center gap-1 h-full justify-end">
                <span className="font-mono-num text-[10px] font-bold text-[#9C6F14]">{Math.round(d.total)}</span>
                <div className="w-full rounded-t-xl bg-[#D4A43A] transition-all" style={{ height: `${pct}%` }} />
                <span className="text-[11px] font-black">{d.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Last 5 Orders */}
      <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h3 className="mb-3 text-sm font-black">آخر 5 أوردرات</h3>
        <div className="space-y-2">
          {last5Orders.length === 0 ? (
            <p className="text-xs font-bold text-[#12100E]/55">لا توجد أوردرات بعد</p>
          ) : (
            last5Orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF6EE] px-4 py-2.5 text-xs">
                <span className="font-mono-num font-black">{o.invoiceNumber}</span>
                <span className="font-bold">{o.type === 'hall' ? `صالة ${o.tableCode || ''}` : 'دليفري'}</span>
                <span className="font-bold text-[#9C6F14]">{o.customerName}</span>
                <span className="font-mono-num font-black text-[#1B6B3A]">{formatEgp(o.total, 'ar')}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== 2. REVIEWS, LOYALTY & INSTALLMENTS PANEL ==================== */
export function AdminReviewsLoyaltyPanel() {
  const { state, refresh } = useSuiteData();
  const [msg, setMsg] = useState('');

  const avgAll = useMemo(() => {
    const arr = state?.reviews || [];
    if (!arr.length) return 0;
    return Math.round((arr.reduce((s, r) => s + r.avgRating, 0) / arr.length) * 10) / 10;
  }, [state?.reviews]);

  return (
    <div className="space-y-6">
      {msg && <p className="rounded-xl bg-[#1B6B3A]/10 px-4 py-2 text-xs font-black text-[#1B6B3A]">{msg}</p>}

      {/* Reviews */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-black"><Star className="h-5 w-5 text-[#D4A43A]" /> تقييمات العملاء</h2>
          <span className="rounded-xl bg-[#0D0C0B] px-3 py-1.5 text-xs font-black text-[#D4A43A]">
            متوسط التقييم: {avgAll} / 5 ({state?.reviews.length || 0} تقييم)
          </span>
        </div>
        <div className="space-y-2">
          {(state?.reviews || []).map((r) => (
            <div key={r.id} className={`rounded-xl border p-3.5 text-xs ${r.alertSent ? 'border-[#9E1C22] bg-red-50' : 'border-[#12100E]/10 bg-[#FAF6EE]'}`}>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-black">{r.customerName} {r.invoiceNumber ? `(${r.invoiceNumber})` : ''}</span>
                <span className="font-mono-num font-black">أكل {r.foodRating}★ · خدمة {r.serviceRating}★ · سرعة {r.speedRating}★</span>
              </div>
              {r.note && <p className="mt-1 font-bold text-[#12100E]/80">{r.note}</p>}
              {r.alertSent && <p className="mt-1 font-black text-[#9E1C22]">⚠️ عميل مش راضي — راجع اوردر {r.invoiceNumber}</p>}
            </div>
          ))}
        </div>
      </div>

      {/* Loyalty Accounts */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h2 className="flex items-center gap-2 text-base font-black"><Gift className="h-5 w-5 text-[#9C6F14]" /> نقاط الولاء (كل 100ج = 10 نقاط | 100 نقطة = 50ج)</h2>
        <div className="space-y-2">
          {(state?.loyaltyAccounts || []).map((a) => (
            <div key={a.phone} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF6EE] p-3 text-xs">
              <div>
                <p className="font-black">{a.name || 'عميل'} — <span dir="ltr" className="font-mono-num">{a.phone}</span></p>
                <p className="font-bold text-[#1B6B3A]">الرصيد: {a.points} نقطة · إجمالي المشتريات: {formatEgp(a.totalSpent, 'ar')}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const r = await grantBirthdayBonus(a.phone);
                    setMsg(r.ok ? '✅ تم إضافة 100 نقطة هدية عيد ميلاد!' : r.error || 'تعذر');
                    refresh();
                  }}
                  className="rounded-lg bg-[#D4A43A] px-3 py-1.5 text-[11px] font-black text-[#0D0C0B]"
                >
                  +100 نقطة عيد ميلاد
                </button>
                <a
                  href={buildWhatsAppLink(a.phone, 'كل سنة وانت طيب! هدية من المطعم تم إضافة 100 نقطة مجانية لرصيدك 🎉')}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1B6B3A] px-3 py-1.5 text-[11px] font-black text-white"
                >
                  <MessageCircle className="h-3 w-3" /> واتساب
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Credit Installments */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h2 className="text-base font-black">العملاء الآجل وتقسيط الفواتير</h2>
        {(state?.installments || []).length === 0 ? (
          <p className="text-xs font-bold text-[#12100E]/55">لا توجد فواتير مقسّطة حالياً</p>
        ) : (
          <div className="space-y-2">
            {(state?.installments || []).map((ins) => (
              <div key={ins.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF6EE] p-3 text-xs">
                <div>
                  <p className="font-black">{ins.customerName} — فاتورة {ins.invoiceNumber}</p>
                  <p className="font-bold text-[#12100E]/75">
                    الإجمالي: {formatEgp(ins.total, 'ar')} · مدفوع اليوم: {formatEgp(ins.paidToday, 'ar')} · المتبقي: {formatEgp(ins.dueLater, 'ar')} (استحقاق {ins.dueDate})
                  </p>
                </div>
                {ins.status === 'paid' ? (
                  <span className="rounded-lg bg-[#1B6B3A] px-3 py-1 text-white font-black">تم السداد</span>
                ) : (
                  <button
                    type="button"
                    onClick={async () => { await markInstallmentPaid(ins.id); refresh(); }}
                    className="rounded-lg bg-[#0D0C0B] px-3 py-1.5 text-[11px] font-black text-[#D4A43A]"
                  >
                    تسجيل السداد
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 3. MULTI-BRANCH PANEL ==================== */
export function AdminBranchesSuitePanel() {
  const { state, refresh } = useSuiteData();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');

  return (
    <div className="space-y-5">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await saveSuiteBranch({ name, address, phone, managerName, managerEmail, active: true });
          setName(''); setAddress(''); setPhone(''); setManagerName(''); setManagerEmail('');
          refresh();
        }}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5 sm:grid-cols-3"
      >
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم الفرع" className="gb-input" />
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="العنوان" className="gb-input" />
        <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className="gb-input text-left font-mono-num" />
        <input value={managerName} onChange={(e) => setManagerName(e.target.value)} placeholder="مدير الفرع" className="gb-input" />
        <input dir="ltr" type="email" value={managerEmail} onChange={(e) => setManagerEmail(e.target.value)} placeholder="manager@branch.com" className="gb-input text-left" />
        <button type="submit" className="rounded-xl bg-[#0D0C0B] text-xs font-black text-[#D4A43A]">+ إضافة فرع</button>
      </form>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {(state?.branches || []).map((b) => (
          <div key={b.id} className="flex items-start justify-between rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-sm font-black"><MapPin className="h-4 w-4 text-[#9C6F14]" /> {b.name}</p>
              <p className="text-xs font-bold text-[#12100E]/70">{b.address}</p>
              <p className="text-[11px] font-bold text-[#9C6F14]">المدير: {b.managerName || '-'} ({b.managerEmail || '-'})</p>
              <p dir="ltr" className="font-mono-num text-right text-[11px]">{b.phone}</p>
            </div>
            {b.id !== 'main' && (
              <button type="button" onClick={async () => { await deleteSuiteBranch(b.id); refresh(); }} className="rounded-lg p-2 text-[#9E1C22]">
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== 4. WHATSAPP DAILY REPORT, BACKUPS & PRINT ALL TABLE QR ==================== */
export function AdminWhatsappBackupSettingsPanel() {
  const { state, refresh } = useSuiteData();
  const { state: pos } = usePosData(true);
  const [draft, setDraft] = useState<SuiteSettings>(DEFAULT_SUITE_SETTINGS);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportPhone, setReportPhone] = useState('01034285561');
  const [showQrSheet, setShowQrSheet] = useState(false);

  useEffect(() => {
    if (state?.settings) setDraft((prev) => ({ ...prev, ...DEFAULT_SUITE_SETTINGS, ...state.settings }));
  }, [state?.settings]);

  useEffect(() => {
    let cancelled = false;
    void fetchDbSettings().then((res) => {
      if (cancelled || !res.ok || !res.settings) return;
      const s = res.settings;
      setDraft((prev) => ({
        ...prev,
        restaurantName: s.restaurant_name || prev.restaurantName,
        logoUrl: s.logo_url !== undefined ? s.logo_url : prev.logoUrl,
        whatsappReportPhone: s.whatsapp_number || prev.whatsappReportPhone,
        whatsappSupport: s.whatsapp_number || prev.whatsappSupport,
        instapayHandle: s.instapay_handle || prev.instapayHandle,
        vodafoneCashNumber: s.vodafone_cash_number || prev.vodafoneCashNumber,
      }));
      if (s.whatsapp_number) setReportPhone(s.whatsapp_number);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    setSaving(true);
    try {
      const [dbRes, suiteRes] = await Promise.all([
        saveDbSettings({
          whatsapp_number: draft.whatsappReportPhone.trim(),
          restaurant_name: draft.restaurantName.trim(),
          logo_url: draft.logoUrl.trim(),
          instapay_handle: draft.instapayHandle.trim(),
          vodafone_cash_number: draft.vodafoneCashNumber.trim(),
        }),
        saveSuiteSettings(draft),
      ]);
      if (!dbRes.ok || !suiteRes.ok) {
        setErr(dbRes.error || suiteRes.error || 'تعذر حفظ الإعدادات في قاعدة البيانات.');
        return;
      }
      setReportPhone(draft.whatsappReportPhone.trim() || reportPhone);
      setMsg('تم الحفظ بنجاح');
      refresh();
      setTimeout(() => setMsg(''), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleLoadReport = async () => {
    const r = await fetchDailyWhatsappReport();
    if (r.ok && r.data) {
      setReportText(r.data.text);
      setReportPhone(r.data.phone);
    }
  };

  return (
    <div className="space-y-6">
      {msg && <p className="rounded-xl bg-[#1B6B3A]/10 px-4 py-2 text-xs font-black text-[#1B6B3A]">{msg}</p>}
      {err && <p className="rounded-xl bg-[#9E1C22]/10 px-4 py-2 text-xs font-black text-[#9E1C22]">{err}</p>}

      {/* Settings Form */}
      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5">
        <h2 className="text-base font-black">إعدادات المطعم + تقرير الواتساب اليومي + QR الدفع</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold">اسم المطعم</label>
            <input value={draft.restaurantName} onChange={(e) => setDraft({ ...draft, restaurantName: e.target.value })} className="gb-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">رابط اللوجو</label>
            <input dir="ltr" value={draft.logoUrl} onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })} placeholder="https://..." className="gb-input text-left" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">رقم واتساب التقرير اليومي</label>
            <input dir="ltr" value={draft.whatsappReportPhone} onChange={(e) => setDraft({ ...draft, whatsappReportPhone: e.target.value })} className="gb-input text-left font-mono-num" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">وقت إرسال التقرير اليومي</label>
            <input type="time" value={draft.whatsappReportTime} onChange={(e) => setDraft({ ...draft, whatsappReportTime: e.target.value })} className="gb-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">عنوان إنستاباي (QR الدفع)</label>
            <input dir="ltr" value={draft.instapayHandle} onChange={(e) => setDraft({ ...draft, instapayHandle: e.target.value })} className="gb-input text-left" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">رقم فودافون كاش (QR الدفع)</label>
            <input dir="ltr" value={draft.vodafoneCashNumber} onChange={(e) => setDraft({ ...draft, vodafoneCashNumber: e.target.value })} className="gb-input text-left font-mono-num" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">رابط الموقع الأساسي للـ QR</label>
            <input dir="ltr" value={draft.qrBaseUrl} onChange={(e) => setDraft({ ...draft, qrBaseUrl: e.target.value })} className="gb-input text-left" />
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-4 py-2.5 text-xs font-black">
            <input
              type="checkbox"
              checked={draft.whatsappReportEnabled}
              onChange={(e) => setDraft({ ...draft, whatsappReportEnabled: e.target.checked })}
              className="h-4 w-4 accent-[#1B6B3A]"
            />
            تفعيل التقرير اليومي على واتساب
          </label>
        </div>
        <button type="submit" disabled={saving} className="rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-black text-[#D4A43A] disabled:opacity-60">
          {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
        </button>
      </form>

      {/* Daily WhatsApp Report Preview */}
      <div className="space-y-3 rounded-2xl border border-[#1B6B3A]/35 bg-[#1B6B3A]/5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-black text-[#1B6B3A]">
            <MessageCircle className="h-5 w-5" /> تقرير اليوم على واتساب ({draft.whatsappReportTime} → {draft.whatsappReportPhone})
          </h3>
          <div className="flex gap-2">
            <button type="button" onClick={handleLoadReport} className="rounded-xl bg-[#0D0C0B] px-4 py-2 text-xs font-black text-[#D4A43A]">
              تجهيز التقرير الآن
            </button>
            {reportText && (
              <a
                href={buildWhatsAppLink(reportPhone, reportText)}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl bg-[#1B6B3A] px-4 py-2 text-xs font-black text-white"
              >
                إرسال على واتساب
              </a>
            )}
          </div>
        </div>
        {reportText && (
          <pre dir="rtl" className="whitespace-pre-wrap rounded-xl border border-[#1B6B3A]/20 bg-white p-4 font-sans text-xs font-bold leading-6">
            {reportText}
          </pre>
        )}
      </div>

      {/* Print QR for All Tables */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-black"><QrCode className="h-5 w-5 text-[#9C6F14]" /> طباعة QR لكل الطاولات</h3>
            <p className="text-xs text-[#12100E]/65">كل ورقة تحتوي على كود الطاولة وQR يفتح المنيو مباشرة: {draft.qrBaseUrl}/menu?table=T5</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowQrSheet((s) => !s)} className="rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-4 py-2 text-xs font-black">
              {showQrSheet ? 'إخفاء المعاينة' : 'معاينة الأكواد'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowQrSheet(true);
                setTimeout(() => printElementInIframe('all-tables-qr-sheet', 'A4'), 250);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-4 py-2 text-xs font-black text-[#0D0C0B]"
            >
              <Printer className="h-4 w-4" /> طباعة QR لكل الطاولات
            </button>
          </div>
        </div>

        {showQrSheet && (
          <div id="all-tables-qr-sheet" className="grid grid-cols-2 gap-4 pt-3 sm:grid-cols-3 lg:grid-cols-4">
            {(pos.tables || []).map((tb) => {
              const url = getTableQrUrl(tb.code, draft.qrBaseUrl);
              return (
                <div key={tb.id} className="qr-card-page rounded-2xl border-2 border-[#0D0C0B] bg-white p-4 text-center">
                  <p className="text-sm font-black text-[#0D0C0B]">{draft.restaurantName}</p>
                  <p className="mt-0.5 text-2xl font-black text-[#9C6F14]">طاولة {tb.code}</p>
                  <div className="my-3 inline-block rounded-xl border border-[#12100E]/15 p-2">
                    <QRCodeCanvas value={url} size={130} />
                  </div>
                  <p className="text-[11px] font-bold">امسح الكود واطلب من موبايلك مباشرة</p>
                  <p dir="ltr" className="mt-1 break-all font-mono-num text-[9px] text-[#12100E]/55">{url}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Automatic Daily Backups (03:00 AM) */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-black"><Database className="h-5 w-5 text-[#9C6F14]" /> النسخ الاحتياطي التلقائي (يومياً 3:00 الفجر)</h3>
            <p className="text-xs text-[#12100E]/65">آخر نسخة احتياطية: {draft.lastBackupDate || 'لم يتم بعد'}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const r = await runManualBackup();
              if (r.ok) { setMsg('✅ تم حفظ نسخة احتياطية جديدة بنجاح'); refresh(); }
            }}
            className="rounded-xl bg-[#0D0C0B] px-4 py-2 text-xs font-black text-[#D4A43A]"
          >
            أخذ نسخة احتياطية الآن
          </button>
        </div>
        <div className="space-y-1.5">
          {(state?.backups || []).slice(0, 8).map((b) => (
            <div key={b.id} className="flex flex-wrap items-center justify-between rounded-xl bg-[#FAF6EE] px-4 py-2 text-xs">
              <span className="font-mono-num font-bold">{new Date(b.createdAt).toLocaleString('ar-EG')}</span>
              <span className="font-black text-[#9C6F14]">{b.kind === 'auto' ? 'تلقائية (3 الفجر)' : 'يدوية'}</span>
              <span className="text-[#12100E]/70">أوردرات: {b.summary.ordersCount} · مخزون: {b.summary.inventoryCount} · موظفين: {b.summary.employeesCount}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
