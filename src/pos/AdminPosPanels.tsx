import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Crown,
  FileSpreadsheet,
  Leaf,
  Lock,
  Plus,
  Printer,
  Trash2,
  Unlock,
} from 'lucide-react';
import { formatEgp } from '../data/restaurant';
import { useStore } from '../store/useStore';
import { exportRowsToExcel, getElapsedMinutes } from './posApi';
import { PosShiftClosing, PosTableArea, PosTableType, VOID_REASONS } from './posTypes';
import PosPrintModal, { PosVoidReportPayload } from './PosPrintModal';
import { usePosData } from './usePosData';

const ADMIN_ROLE_LABELS: Record<string, string> = {
  admin: 'إدارة',
  owner: 'المالك',
  cashier: 'كاشير',
  hall_cashier: 'كاشير صالة',
  delivery_cashier: 'كاشير دليفري',
  delivery: 'مندوب',
  all: 'تقرير مجمع (كل الكاشيرية)',
};

const TYPE_TO_AREA: Record<PosTableType, PosTableArea> = {
  عادية: 'indoor',
  تراس: 'terrace',
  VIP: 'vip',
};

function resolveTableType(type?: PosTableType, area?: PosTableArea): PosTableType {
  if (type === 'VIP' || type === 'تراس' || type === 'عادية') return type;
  if (area === 'vip') return 'VIP';
  if (area === 'terrace') return 'تراس';
  return 'عادية';
}

export function AdminPosConfigPanel() {
  const { currentUser, menuItems, categories } = useStore();
  const { state, saveTable, deleteTable, releaseTable, saveExtra, deleteExtra, saveSettings } = usePosData(true);

  const isOwner =
    currentUser?.email?.toLowerCase() === 'admin@elmotam.com' ||
    (currentUser?.role as string) === 'owner';
  const canManageTables =
    isOwner ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'hall_cashier' ||
    currentUser?.role === 'cashier';

  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const notify = (t: string) => {
    setErrMsg('');
    setMsg(t);
    window.setTimeout(() => setMsg(''), 3000);
  };
  const notifyErr = (t: string) => {
    setMsg('');
    setErrMsg(t);
    window.setTimeout(() => setErrMsg(''), 4000);
  };

  // New Table
  const [tblCode, setTblCode] = useState('');
  const [tblName, setTblName] = useState('');
  const [tblSeats, setTblSeats] = useState('4');
  const [tblType, setTblType] = useState<PosTableType>('عادية');

  // New Extra
  const [extName, setExtName] = useState('');
  const [extPrice, setExtPrice] = useState('15');
  const [extApplies, setExtApplies] = useState('all');
  const [extRequired, setExtRequired] = useState(false);

  // Settings
  const [servicePct, setServicePct] = useState(String(state.settings.servicePercent ?? 12));
  const [serviceEnabled, setServiceEnabled] = useState(state.settings.serviceEnabled !== false);
  const [taxPct, setTaxPct] = useState(String(state.settings.taxPercent ?? 14));
  const [taxEnabled, setTaxEnabled] = useState(state.settings.taxEnabled !== false);
  const [commType, setCommType] = useState<'percent' | 'fixed'>(state.settings.deliveryCommissionType);
  const [commVal, setCommVal] = useState(String(state.settings.deliveryCommissionValue ?? 10));
  const [commBase, setCommBase] = useState<'total' | 'count'>(state.settings.deliveryCommissionBase);
  const [overrideLim, setOverrideLim] = useState(String(state.settings.managerOverrideLimit ?? 200));
  const [maxDiscPct, setMaxDiscPct] = useState(String(state.settings.maxCashierDiscountPercent ?? 10));

  useEffect(() => {
    setServicePct(String(state.settings.servicePercent ?? 12));
    setServiceEnabled(state.settings.serviceEnabled !== false);
    setTaxPct(String(state.settings.taxPercent ?? 14));
    setTaxEnabled(state.settings.taxEnabled !== false);
    setCommType(state.settings.deliveryCommissionType);
    setCommVal(String(state.settings.deliveryCommissionValue ?? 10));
    setCommBase(state.settings.deliveryCommissionBase);
    setOverrideLim(String(state.settings.managerOverrideLimit ?? 200));
    setMaxDiscPct(String(state.settings.maxCashierDiscountPercent ?? 10));
  }, [state.settings]);

  // Promo & Credit Customer
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoVal, setPromoVal] = useState('10');
  const [credName, setCredName] = useState('');
  const [credPhone, setCredPhone] = useState('');

  return (
    <div dir="rtl" className="space-y-6">
      {msg && <p className="rounded-xl border border-green-300 bg-green-50 px-4 py-2.5 text-xs font-black text-green-800">{msg}</p>}
      {errMsg && <p className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-black text-[#9E1C22]">{errMsg}</p>}

      {/* 1. Tables Manager (Up to 100 tables in D1) */}
      <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black">إدارة طاولات الصالة ({state.tables.length} / 100 طاولة)</h2>
          <span className="rounded-lg bg-[#FAF6EE] px-3 py-1 text-[11px] font-bold text-[#12100E]/70">
            الحد الأقصى 100 طاولة
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <input value={tblCode} onChange={(e) => setTblCode(e.target.value)} placeholder="الرقم (مثال: T21)" className="gb-input" />
          <input value={tblName} onChange={(e) => setTblName(e.target.value)} placeholder="الاسم (مثال: VIP 4)" className="gb-input" />
          <select value={tblSeats} onChange={(e) => setTblSeats(e.target.value)} className="gb-input">
            {[2, 4, 6, 8, 10, 12, 16].map((s) => <option key={s} value={s}>{s} كراسي</option>)}
          </select>
          <select value={tblType} onChange={(e) => setTblType(e.target.value as PosTableType)} className="gb-input">
            <option value="عادية">عادية</option>
            <option value="تراس">تراس</option>
            <option value="VIP">VIP</option>
          </select>
          <button
            type="button"
            disabled={state.tables.length >= 100}
            onClick={async () => {
              if (state.tables.length >= 100) {
                notifyErr('الحد الأقصى المسموح به هو 100 طاولة.');
                return;
              }
              const nextNum = state.tables.length + 1;
              const code = tblCode.trim() || `T${nextNum}`;
              const res = await saveTable({
                code,
                name: tblName.trim() || `طاولة ${nextNum}`,
                seats: Number(tblSeats) || 4,
                area: TYPE_TO_AREA[tblType],
                type: tblType,
                status: 'available',
                sortOrder: nextNum,
              });
              if (res.ok) {
                setTblCode('');
                setTblName('');
                notify('تم إضافة الطاولة وحفظها في قاعدة البيانات');
              } else {
                notifyErr(res.error || 'تعذر إضافة الطاولة');
              }
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-black text-[#D4A43A] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> + إضافة طاولة
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {state.tables.map((t) => {
            const tableType = resolveTableType(t.type, t.area);
            const statusLabel =
              t.status === 'occupied' ? 'مشغولة' : t.status === 'reserved' ? 'محجوزة' : 'فاضية';
            const statusCls =
              t.status === 'occupied'
                ? 'bg-red-100 text-[#9E1C22]'
                : t.status === 'reserved'
                ? 'bg-amber-100 text-amber-900'
                : 'bg-emerald-100 text-emerald-800';
            return (
              <div
                key={t.id}
                className={`flex flex-col justify-between gap-2 rounded-xl border p-3 text-xs ${
                  tableType === 'VIP'
                    ? 'border-[#D4A43A]/60 bg-amber-50/40'
                    : tableType === 'تراس'
                    ? 'border-emerald-300/70 bg-emerald-50/30'
                    : 'border-[#12100E]/10 bg-[#FAF6EE]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-black text-[#12100E]">{t.code} — {t.name}</p>
                    <p className="text-[10px] text-[#12100E]/65">{t.seats} كراسي</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${statusCls}`}>
                      {statusLabel}
                    </span>
                    <button
                      type="button"
                      title="حذف طاولة"
                      onClick={async () => {
                        const res = await deleteTable(t.id);
                        if (res.ok) notify(`تم حذف الطاولة ${t.code}`);
                        else notifyErr(res.error || 'تعذر حذف الطاولة');
                      }}
                      className="rounded p-1 text-[#9E1C22] hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-black ${
                    tableType === 'VIP'
                      ? 'bg-[#D4A43A]/25 text-[#9C6F14]'
                      : tableType === 'تراس'
                      ? 'bg-emerald-800 text-white'
                      : 'bg-blue-100 text-blue-900'
                  }`}>
                    {tableType === 'VIP' && <Crown className="h-3 w-3" />}
                    {tableType === 'تراس' && <Leaf className="h-3 w-3" />}
                    {tableType}
                  </span>

                  {canManageTables && (
                    <select
                      value={tableType}
                      onChange={async (e) => {
                        const nextType = e.target.value as PosTableType;
                        const res = await saveTable({
                          ...t,
                          type: nextType,
                          area: TYPE_TO_AREA[nextType],
                        });
                        if (res.ok) notify(`تم تحديث نوع الطاولة ${t.code} إلى ${nextType}`);
                        else notifyErr(res.error || 'تعذر تعديل نوع الطاولة');
                      }}
                      className="rounded-lg border border-[#12100E]/15 bg-white px-2 py-1 text-[10px] font-bold"
                    >
                      <option value="عادية">عادية</option>
                      <option value="تراس">تراس</option>
                      <option value="VIP">VIP</option>
                    </select>
                  )}
                </div>

                {t.status !== 'available' && canManageTables && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await releaseTable(t.id);
                      if (res.ok) notify(`تم تحرير الطاولة ${t.code} وإعادتها متاحة`);
                      else notifyErr(res.error || 'تعذر تحرير الطاولة');
                    }}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#0D0C0B] py-1 text-[10px] font-black text-[#D4A43A]"
                  >
                    <Unlock className="h-3 w-3" /> فك / تحرير الطاولة
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Extras Manager */}
      <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h2 className="text-base font-black">إدارة الإضافات (Extras)</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
          <input value={extName} onChange={(e) => setExtName(e.target.value)} placeholder="اسم الإضافة (جبنة زيادة)" className="gb-input" />
          <input type="number" min="0" value={extPrice} onChange={(e) => setExtPrice(e.target.value)} placeholder="السعر (ج.م)" className="gb-input" />
          <select value={extApplies} onChange={(e) => setExtApplies(e.target.value)} className="gb-input">
            <option value="all">كل الأصناف</option>
            {categories.map((c) => <option key={c.id} value={c.id}>قسم: {c.name}</option>)}
            {menuItems.map((m) => <option key={m.id} value={m.id}>صنف: {m.name}</option>)}
          </select>
          <label className="flex items-center gap-2 rounded-xl border px-3 text-xs font-bold">
            <input type="checkbox" checked={extRequired} onChange={(e) => setExtRequired(e.target.checked)} />
            إجبارية
          </label>
          <button
            type="button"
            onClick={async () => {
              if (!extName.trim()) return;
              const res = await saveExtra({ name: extName.trim(), price: Number(extPrice) || 0, appliesTo: extApplies, required: extRequired, active: true });
              if (res.ok) {
                setExtName('');
                setExtPrice('0');
                setExtRequired(false);
                notify('تم حفظ الإضافة');
              }
            }}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0D0C0B] text-xs font-black text-[#D4A43A]"
          >
            <Plus className="h-4 w-4" /> إضافة
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {state.extras.map((ex) => (
            <div key={ex.id} className="flex items-center justify-between rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] px-3 py-2 text-xs">
              <div>
                <p className="font-black">{ex.name} {ex.required && <span className="text-[#9E1C22]">(إجبارية)</span>}</p>
                <p className="text-[10px] text-[#9C6F14]">{ex.price > 0 ? `+${formatEgp(ex.price, 'ar')}` : 'مجاني'} — {ex.appliesTo === 'all' ? 'الكل' : ex.appliesTo}</p>
              </div>
              <button type="button" onClick={() => deleteExtra(ex.id)} className="text-[#9E1C22]"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      </div>

      {/* 3. POS Tax, Service & Delivery Commission Settings */}
      <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h2 className="text-base font-black">إعدادات الخدمة والضريبة وعمولة الدليفري</h2>
        {isOwner ? (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#D4A43A]/45 bg-[#FAF6EE] p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-black">ضريبة الخدمة % (الصالة)</label>
                <button
                  type="button"
                  onClick={() => setServiceEnabled((v) => !v)}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-black ${
                    serviceEnabled ? 'bg-[#1B6B3A] text-white' : 'bg-[#9E1C22]/15 text-[#9E1C22]'
                  }`}
                >
                  {serviceEnabled ? 'مفعلة ✓' : 'ملغاة ✕'}
                </button>
              </div>
              <input
                type="number"
                min="0"
                max="100"
                disabled={!serviceEnabled}
                value={servicePct}
                onChange={(e) => setServicePct(e.target.value)}
                className="gb-input disabled:opacity-50"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-black">الضريبة %</label>
                <button
                  type="button"
                  onClick={() => setTaxEnabled((v) => !v)}
                  className={`rounded-lg px-2.5 py-1 text-[10px] font-black ${
                    taxEnabled ? 'bg-[#1B6B3A] text-white' : 'bg-[#9E1C22]/15 text-[#9E1C22]'
                  }`}
                >
                  {taxEnabled ? 'مفعلة ✓' : 'ملغاة ✕'}
                </button>
              </div>
              <input
                type="number"
                min="0"
                max="100"
                disabled={!taxEnabled}
                value={taxPct}
                onChange={(e) => setTaxPct(e.target.value)}
                className="gb-input disabled:opacity-50"
              />
            </div>
          </div>
        ) : (
          <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
            تعديل وتفعيل ضريبة الخدمة والضريبة متاح للمالك فقط (admin@elmotam.com). القيمة الحالية: الخدمة {state.settings.serviceEnabled !== false ? `${state.settings.servicePercent}%` : 'ملغاة'} | الضريبة {state.settings.taxEnabled !== false ? `${state.settings.taxPercent}%` : 'ملغاة'}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold">حد موافقة المدير للفويد (ج.م)</label>
            <input type="number" value={overrideLim} onChange={(e) => setOverrideLim(e.target.value)} className="gb-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">أقصى خصم للكاشير %</label>
            <input type="number" value={maxDiscPct} onChange={(e) => setMaxDiscPct(e.target.value)} className="gb-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">نسبة المطعم على الدليفري</label>
            <select value={commType} onChange={(e) => setCommType(e.target.value as any)} className="gb-input">
              <option value="percent">نسبة مئوية % (مثلاً 10%)</option>
              <option value="fixed">مبلغ ثابت على كل أوردر (ج.م)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">القيمة</label>
            <input type="number" value={commVal} onChange={(e) => setCommVal(e.target.value)} className="gb-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">تُحسب على</label>
            <select value={commBase} onChange={(e) => setCommBase(e.target.value as any)} className="gb-input">
              <option value="total">إجمالي المبيعات</option>
              <option value="count">عدد الأوردرات</option>
            </select>
          </div>
        </div>

        {/* Promo Codes */}
        <div className="space-y-2 border-t border-[#12100E]/10 pt-3">
          <p className="text-xs font-black">أكواد الخصم للكاشير:</p>
          <div className="flex flex-wrap gap-2">
            <input value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="الكود (SAVE10)" className="gb-input !w-36" />
            <select value={promoType} onChange={(e) => setPromoType(e.target.value as any)} className="gb-input !w-28">
              <option value="percent">%</option>
              <option value="fixed">ج.م</option>
            </select>
            <input type="number" value={promoVal} onChange={(e) => setPromoVal(e.target.value)} className="gb-input !w-24" />
            <button
              type="button"
              onClick={async () => {
                if (!promoCode.trim()) return;
                const next = [...(state.settings.promoCodes || []), { code: promoCode.trim().toUpperCase(), type: promoType, value: Number(promoVal) || 0 }];
                await saveSettings({ promoCodes: next });
                setPromoCode('');
                notify('تم إضافة كود الخصم');
              }}
              className="rounded-xl bg-[#0D0C0B] px-4 py-2 text-xs font-black text-[#D4A43A]"
            >
              + إضافة كود
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(state.settings.promoCodes || []).map((p, idx) => (
              <span key={idx} className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                {p.code}: {p.value}{p.type === 'percent' ? '%' : 'ج'}
                <button type="button" onClick={() => saveSettings({ promoCodes: state.settings.promoCodes.filter((_, i) => i !== idx) })}>×</button>
              </span>
            ))}
          </div>
        </div>

        {/* Credit Customers */}
        <div className="space-y-2 border-t border-[#12100E]/10 pt-3">
          <p className="text-xs font-black">عملاء الآجل المعتمدين:</p>
          <div className="flex flex-wrap gap-2">
            <input value={credName} onChange={(e) => setCredName(e.target.value)} placeholder="اسم العميل" className="gb-input !w-44" />
            <input value={credPhone} onChange={(e) => setCredPhone(e.target.value)} placeholder="الموبايل" className="gb-input !w-36" />
            <button
              type="button"
              onClick={async () => {
                if (!credName.trim()) return;
                const next = [...(state.settings.creditCustomers || []), { id: `cc_${Date.now()}`, name: credName.trim(), phone: credPhone.trim() }];
                await saveSettings({ creditCustomers: next });
                setCredName('');
                setCredPhone('');
                notify('تم إضافة عميل الآجل');
              }}
              className="rounded-xl bg-[#0D0C0B] px-4 py-2 text-xs font-black text-[#D4A43A]"
            >
              + إضافة عميل
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={async () => {
            const payload: Record<string, unknown> = {
              deliveryCommissionType: commType,
              deliveryCommissionValue: Number(commVal) || 0,
              deliveryCommissionBase: commBase,
              managerOverrideLimit: Number(overrideLim) || 200,
              maxCashierDiscountPercent: Number(maxDiscPct) || 10,
            };
            if (isOwner) {
              payload.servicePercent = Math.max(0, Number(servicePct) || 0);
              payload.serviceEnabled = serviceEnabled;
              payload.taxPercent = Math.max(0, Number(taxPct) || 0);
              payload.taxEnabled = taxEnabled;
            }
            const res = await saveSettings(payload);
            if (res.ok) notify('تم حفظ إعدادات الكاشير بنجاح');
            else notifyErr(res.error || 'تعذر حفظ الإعدادات');
          }}
          className="rounded-xl bg-[#1B6B3A] px-6 py-2.5 text-xs font-black text-white"
        >
          حفظ الإعدادات
        </button>
      </div>
    </div>
  );
}

type ReportSubTab = 'sales' | 'voids' | 'holds' | 'discounts' | 'extras' | 'closings';

export function AdminPosReportsPanel({ initialTab = 'sales' }: { initialTab?: ReportSubTab }) {
  const { restaurantSettings } = useStore();
  const { state, unlockShift } = usePosData(true);

  const [tab, setTab] = useState<ReportSubTab>(initialTab);
  const [dateFilter, setDateFilter] = useState('');
  const [cashierFilter, setCashierFilter] = useState('all');
  const [reasonFilter, setReasonFilter] = useState('all');
  const [printClosing, setPrintClosing] = useState<PosShiftClosing | null>(null);
  const [printVoidReport, setPrintVoidReport] = useState<PosVoidReportPayload | null>(null);
  const [msg, setMsg] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

  const allCashiers = useMemo(() => {
    const names = new Set<string>();
    state.orders.forEach((o) => o.cashierName && names.add(o.cashierName));
    state.voidLogs.forEach((v) => v.cashierName && names.add(v.cashierName));
    state.closings.forEach((c) => c.cashierName && names.add(c.cashierName));
    return Array.from(names);
  }, [state]);

  // Void alerts (>5 voids in a single day for any cashier)
  const highVoidCashiers = useMemo(() => {
    const map = new Map<string, number>();
    state.voidLogs
      .filter((v) => (v.createdAt || '').slice(0, 10) === today)
      .forEach((v) => map.set(v.cashierName, (map.get(v.cashierName) || 0) + 1));
    return Array.from(map.entries()).filter(([, cnt]) => cnt > 5);
  }, [state.voidLogs, today]);

  const filteredVoids = useMemo(() => {
    return state.voidLogs.filter((v) => {
      if (dateFilter && !(v.createdAt || '').startsWith(dateFilter)) return false;
      if (cashierFilter !== 'all' && v.cashierName !== cashierFilter) return false;
      if (reasonFilter !== 'all' && v.reason !== reasonFilter) return false;
      return true;
    });
  }, [state.voidLogs, dateFilter, cashierFilter, reasonFilter]);

  const voidStats = useMemo(() => {
    const sumSince = (since: string) =>
      state.voidLogs.filter((v) => (v.createdAt || '').slice(0, 10) >= since).reduce((s, v) => s + v.total, 0);
    return {
      today: sumSince(today),
      week: sumSince(weekAgo),
      month: sumSince(monthAgo),
    };
  }, [state.voidLogs, today, weekAgo, monthAgo]);

  const salesStats = useMemo(() => {
    const valid = state.orders.filter((o) => o.status !== 'voided');
    const sumRange = (since: string) =>
      valid.filter((o) => (o.openedAt || '').slice(0, 10) >= since).reduce((s, o) => s + (Number(o.total) || 0), 0);

    const byTable = new Map<string, number>();
    const hallDurations: number[] = [];
    const extrasCount = new Map<string, { name: string; count: number; total: number }>();

    for (const o of valid) {
      if (o.type === 'hall' && o.tableCode) {
        byTable.set(o.tableCode, (byTable.get(o.tableCode) || 0) + (Number(o.total) || 0));
        if (o.closedAt) {
          hallDurations.push(getElapsedMinutes(o.openedAt, new Date(o.closedAt).getTime()));
        }
      }
      for (const it of o.items || []) {
        if (it.voided) continue;
        for (const ex of it.extras || []) {
          const cur = extrasCount.get(ex.name) || { name: ex.name, count: 0, total: 0 };
          cur.count += (ex.qty || 1) * (it.qty || 1);
          cur.total += (ex.price || 0) * (ex.qty || 1) * (it.qty || 1);
          extrasCount.set(ex.name, cur);
        }
      }
    }
    const busiest = Array.from(byTable.entries()).sort((a, b) => b[1] - a[1])[0];
    const avgDur = hallDurations.length ? Math.round(hallDurations.reduce((a, b) => a + b, 0) / hallDurations.length) : 0;

    return {
      today: sumRange(today),
      week: sumRange(weekAgo),
      month: sumRange(monthAgo),
      busiestTable: busiest ? `${busiest[0]} (${formatEgp(busiest[1], 'ar')})` : '-',
      avgDurationMin: avgDur,
      topExtras: Array.from(extrasCount.values()).sort((a, b) => b.count - a.count),
    };
  }, [state.orders, today, weekAgo, monthAgo]);

  const filteredClosings = useMemo(() => {
    return state.closings.filter((c) => {
      if (dateFilter && c.date !== dateFilter) return false;
      if (cashierFilter !== 'all' && c.cashierName !== cashierFilter) return false;
      return true;
    });
  }, [state.closings, dateFilter, cashierFilter]);

  const buildCombinedClosing = (list: PosShiftClosing[], label: string): PosShiftClosing => {
    const itemsMap = new Map<string, { name: string; qty: number; total: number }>();
    const extrasMap = new Map<string, { name: string; count: number; total: number }>();
    let hallOrdersCount = 0;
    let deliveryOrdersCount = 0;
    let cashSales = 0;
    let visaSales = 0;
    let walletSales = 0;
    let creditSales = 0;
    let totalSales = 0;
    let discountsTotal = 0;
    let voidsTotal = 0;
    let holdsCount = 0;
    let commissionTotal = 0;
    let netTotal = 0;
    let expectedCash = 0;
    let actualCash = 0;
    let variance = 0;

    for (const c of list) {
      hallOrdersCount += Number(c.hallOrdersCount) || 0;
      deliveryOrdersCount += Number(c.deliveryOrdersCount) || 0;
      cashSales += Number(c.cashSales) || 0;
      visaSales += Number(c.visaSales) || 0;
      walletSales += Number(c.walletSales) || 0;
      creditSales += Number(c.creditSales) || 0;
      totalSales += Number(c.totalSales) || 0;
      discountsTotal += Number(c.discountsTotal) || 0;
      voidsTotal += Number(c.voidsTotal) || 0;
      holdsCount += Number(c.holdsCount) || 0;
      commissionTotal += Number(c.commissionTotal) || 0;
      netTotal += Number(c.netTotal) || 0;
      expectedCash += Number(c.expectedCash) || 0;
      actualCash += Number(c.actualCash) || 0;
      variance += Number(c.variance) || 0;
      for (const it of c.itemsBreakdown || []) {
        const cur = itemsMap.get(it.name) || { name: it.name, qty: 0, total: 0 };
        cur.qty += Number(it.qty) || 0;
        cur.total += Number(it.total) || 0;
        itemsMap.set(it.name, cur);
      }
      for (const ex of c.extrasBreakdown || []) {
        const cur = extrasMap.get(ex.name) || { name: ex.name, count: 0, total: 0 };
        cur.count += Number(ex.count) || 0;
        cur.total += Number(ex.total) || 0;
        extrasMap.set(ex.name, cur);
      }
    }

    const reportDate = dateFilter || today;
    return {
      id: `combined_${Date.now()}`,
      shiftNumber: `ALL-${reportDate.replace(/-/g, '')}`,
      cashierUid: 'all',
      cashierName: label,
      cashierRole: 'all',
      date: reportDate,
      openedAt: list[list.length - 1]?.openedAt || `${reportDate}T08:00:00.000Z`,
      closedAt: list[0]?.closedAt || new Date().toISOString(),
      hallOrdersCount,
      deliveryOrdersCount,
      cashSales,
      visaSales,
      walletSales,
      creditSales,
      totalSales,
      discountsTotal,
      voidsTotal,
      holdsCount,
      extrasBreakdown: Array.from(extrasMap.values()),
      itemsBreakdown: Array.from(itemsMap.values()),
      commissionTotal,
      netTotal,
      expectedCash,
      actualCash,
      variance,
      notes: `تقرير مجمع لعدد ${list.length} تقفيلة`,
      locked: true,
    };
  };

  const handlePrintPage = () => {
    if (tab === 'voids') {
      setPrintVoidReport({
        date: dateFilter || today,
        cashierLabel: cashierFilter === 'all' ? 'كل الكاشيرية' : cashierFilter,
        voids: filteredVoids,
        totalLoss: filteredVoids.reduce((s, v) => s + (Number(v.total) || 0), 0),
      });
      return;
    }
    window.print();
  };

  return (
    <div dir="rtl" className="space-y-4">
      {/* High Void Alert */}
      {highVoidCashiers.length > 0 && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-500 bg-red-600 px-4 py-3 text-xs font-black text-white">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>
            تنبيه عاجل: راجع {highVoidCashiers.map(([name, cnt]) => `كاشير ${name} (${cnt} فويد اليوم)`).join(' — ')}
          </span>
        </div>
      )}

      {msg && <p className="rounded-xl bg-green-50 px-4 py-2 text-xs font-black text-green-800">{msg}</p>}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-2.5">
        {([
          ['sales', 'تقرير المبيعات'],
          ['voids', 'تقرير الفويد'],
          ['holds', 'تقرير الهولد'],
          ['discounts', 'تقرير الخصومات'],
          ['extras', 'الأكثر طلباً (إضافات)'],
          ['closings', 'تقارير التقفيلة'],
        ] as [ReportSubTab, string][]).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-black ${
              tab === id ? 'bg-[#0D0C0B] text-[#D4A43A]' : 'bg-[#FAF6EE] text-[#12100E]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-3">
        <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="gb-input !w-auto" />
        <select value={cashierFilter} onChange={(e) => setCashierFilter(e.target.value)} className="gb-input !w-auto">
          <option value="all">كل الكاشيرية</option>
          {allCashiers.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        {tab === 'voids' && (
          <select value={reasonFilter} onChange={(e) => setReasonFilter(e.target.value)} className="gb-input !w-auto">
            <option value="all">كل الأسباب</option>
            {VOID_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        )}
        <button type="button" onClick={handlePrintPage} className="inline-flex items-center gap-1 rounded-xl border bg-white px-3 py-2 text-xs font-black">
          <Printer className="h-3.5 w-3.5" /> طباعة / PDF
        </button>
      </div>

      {/* SALES */}
      {tab === 'sales' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-2xl bg-[#FFFDF9] p-4 border"><p className="text-[11px] text-[#12100E]/60">مبيعات اليوم</p><p className="font-mono-num text-lg font-black">{formatEgp(salesStats.today, 'ar')}</p></div>
            <div className="rounded-2xl bg-[#FFFDF9] p-4 border"><p className="text-[11px] text-[#12100E]/60">الأسبوع</p><p className="font-mono-num text-lg font-black">{formatEgp(salesStats.week, 'ar')}</p></div>
            <div className="rounded-2xl bg-[#FFFDF9] p-4 border"><p className="text-[11px] text-[#12100E]/60">الشهر</p><p className="font-mono-num text-lg font-black">{formatEgp(salesStats.month, 'ar')}</p></div>
            <div className="rounded-2xl bg-[#FFFDF9] p-4 border"><p className="text-[11px] text-[#12100E]/60">متوسط مدة الجلوس</p><p className="font-mono-num text-lg font-black">{salesStats.avgDurationMin} دقيقة</p></div>
            <div className="rounded-2xl bg-[#FFFDF9] p-4 border"><p className="text-[11px] text-[#12100E]/60">أكثر طاولة عملاً</p><p className="text-sm font-black">{salesStats.busiestTable}</p></div>
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                `pos-sales-${today}.xlsx`,
                'المبيعات',
                state.orders.map((o) => ({
                  الفاتورة: o.invoiceNumber,
                  النوع: o.type === 'hall' ? 'صالة' : 'دليفري',
                  الطاولة: o.tableCode || '-',
                  الكاشير: o.cashierName,
                  التاريخ: o.openedAt.slice(0, 16),
                  الإجمالي: o.total,
                  الحالة: o.status,
                }))
              )
            }
            className="inline-flex items-center gap-1 rounded-xl bg-[#1B6B3A] px-4 py-2 text-xs font-black text-white"
          >
            <FileSpreadsheet className="h-4 w-4" /> تصدير Excel
          </button>
        </div>
      )}

      {/* VOIDS */}
      {tab === 'voids' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4"><p className="text-[11px] font-bold text-red-800">خسارة اليوم</p><p className="font-mono-num text-lg font-black text-[#9E1C22]">{formatEgp(voidStats.today, 'ar')}</p></div>
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4"><p className="text-[11px] font-bold text-red-800">خسارة الأسبوع</p><p className="font-mono-num text-lg font-black text-[#9E1C22]">{formatEgp(voidStats.week, 'ar')}</p></div>
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4"><p className="text-[11px] font-bold text-red-800">خسارة الشهر</p><p className="font-mono-num text-lg font-black text-[#9E1C22]">{formatEgp(voidStats.month, 'ar')}</p></div>
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                `void-report-${today}.xlsx`,
                'تقرير الفويد',
                filteredVoids.map((v) => ({
                  التاريخ: v.createdAt.slice(0, 16),
                  الفاتورة: v.invoiceNumber,
                  الطاولة: v.tableCode,
                  الصنف: v.itemName,
                  الكمية: v.qty,
                  السعر: v.total,
                  السبب: v.reason,
                  ملاحظة: v.note,
                  الكاشير: v.cashierName,
                  'موافقة مدير': v.approvedByManager ? 'نعم' : 'لا',
                }))
              )
            }
            className="inline-flex items-center gap-1 rounded-xl bg-[#1B6B3A] px-4 py-2 text-xs font-black text-white"
          >
            <FileSpreadsheet className="h-4 w-4" /> تصدير Excel
          </button>
          <div className="overflow-x-auto rounded-2xl border bg-[#FFFDF9]">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF6EE]">
                <tr><th className="p-3">التاريخ</th><th className="p-3">الطاولة</th><th className="p-3">الصنف</th><th className="p-3">الكاشير</th><th className="p-3">السبب</th><th className="p-3">المبلغ</th><th className="p-3">موافقة مدير</th></tr>
              </thead>
              <tbody>
                {filteredVoids.map((v) => (
                  <tr key={v.id} className="border-t">
                    <td className="p-3 font-mono-num">{v.createdAt.slice(0, 16).replace('T', ' ')}</td>
                    <td className="p-3 font-bold">{v.tableCode || '-'}</td>
                    <td className="p-3 font-black">{v.itemName}</td>
                    <td className="p-3">{v.cashierName}</td>
                    <td className="p-3 text-[#9E1C22] font-bold">{v.reason} {v.note ? `(${v.note})` : ''}</td>
                    <td className="p-3 font-mono-num font-black">{formatEgp(v.total, 'ar')}</td>
                    <td className="p-3">{v.approvedByManager ? '✓ نعم' : 'لا'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* HOLDS */}
      {tab === 'holds' && (
        <div className="overflow-x-auto rounded-2xl border bg-[#FFFDF9]">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#FAF6EE]">
              <tr><th className="p-3">الصنف</th><th className="p-3">الطاولة</th><th className="p-3">المدة</th><th className="p-3">الكاشير</th><th className="p-3">الوقت</th><th className="p-3">الحالة</th></tr>
            </thead>
            <tbody>
              {state.holdLogs.map((h) => (
                <tr key={h.id} className="border-t">
                  <td className="p-3 font-black">{h.itemName}</td>
                  <td className="p-3">{h.tableCode || '-'}</td>
                  <td className="p-3">{h.durationMin ? `${h.durationMin} دقيقة` : 'يدوي'}</td>
                  <td className="p-3">{h.cashierName}</td>
                  <td className="p-3 font-mono-num">{h.heldAt.slice(0, 16).replace('T', ' ')}</td>
                  <td className="p-3">{h.releasedAt ? 'تم الإرسال للمطبخ' : 'HOLD'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* DISCOUNTS */}
      {tab === 'discounts' && (
        <div className="overflow-x-auto rounded-2xl border bg-[#FFFDF9]">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#FAF6EE]">
              <tr><th className="p-3">الفاتورة</th><th className="p-3">القيمة</th><th className="p-3">المخصوم</th><th className="p-3">الكاشير</th><th className="p-3">السبب / الكود</th><th className="p-3">موافقة مدير</th></tr>
            </thead>
            <tbody>
              {state.discountLogs.map((d) => (
                <tr key={d.id} className="border-t">
                  <td className="p-3 font-mono-num font-bold">{d.invoiceNumber}</td>
                  <td className="p-3">{d.value}{d.type === 'percent' ? '%' : 'ج'}</td>
                  <td className="p-3 font-mono-num font-black text-amber-800">-{formatEgp(d.amount, 'ar')}</td>
                  <td className="p-3">{d.cashierName}</td>
                  <td className="p-3">{d.code || d.reason || '-'}</td>
                  <td className="p-3">{d.approvedByManager ? '✓ نعم' : 'لا'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TOP EXTRAS */}
      {tab === 'extras' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {salesStats.topExtras.map((ex, idx) => (
            <div key={idx} className="flex items-center justify-between rounded-2xl border bg-[#FFFDF9] p-4 text-xs">
              <div>
                <p className="font-black">{ex.name}</p>
                <p className="text-[11px] text-[#9C6F14]">اتطلبت {ex.count} مرة</p>
              </div>
              <span className="font-mono-num font-black text-[#1B6B3A]">{formatEgp(ex.total, 'ar')}</span>
            </div>
          ))}
        </div>
      )}

      {/* CLOSINGS (تقارير التقفيلة) */}
      {tab === 'closings' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {cashierFilter !== 'all' && filteredClosings.length > 0 && (
              <button
                type="button"
                onClick={() => setPrintClosing(filteredClosings[0])}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-4 py-2.5 text-xs font-black text-[#0D0C0B]"
              >
                <Printer className="h-4 w-4" /> استخراج تقفيلة ({cashierFilter})
              </button>
            )}
            <button
              type="button"
              disabled={filteredClosings.length === 0}
              onClick={() =>
                setPrintClosing(
                  buildCombinedClosing(
                    filteredClosings,
                    cashierFilter === 'all' ? 'تقرير مجمع لجميع الكاشيرية' : cashierFilter
                  )
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-4 py-2.5 text-xs font-black text-[#D4A43A] disabled:opacity-50"
            >
              <Printer className="h-4 w-4" /> استخراج الكل (طباعة / PDF)
            </button>
            <button
              type="button"
              onClick={() =>
                exportRowsToExcel(
                  `all-closings-${dateFilter || today}.xlsx`,
                  'تقارير التقفيلة',
                  filteredClosings.map((c) => ({
                    'رقم الشيفت': c.shiftNumber,
                    التاريخ: c.date,
                    الكاشير: c.cashierName,
                    الدور: ADMIN_ROLE_LABELS[c.cashierRole] || c.cashierRole,
                    المبيعات: c.totalSales,
                    كاش: c.cashSales,
                    فيزا: c.visaSales,
                    محفظة: c.walletSales,
                    آجل: c.creditSales,
                    الخصومات: c.discountsTotal,
                    الفويد: c.voidsTotal,
                    'نسبة المطعم': c.commissionTotal,
                    الصافي: c.netTotal,
                    'المسلم فعليا': c.actualCash,
                    'العجز/الزيادة': c.variance,
                  }))
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B6B3A] px-4 py-2.5 text-xs font-black text-white"
            >
              <FileSpreadsheet className="h-4 w-4" /> استخراج الكل (Excel)
            </button>
          </div>

          <div className="space-y-2.5">
            {filteredClosings.length === 0 ? (
              <p className="rounded-2xl border bg-[#FFFDF9] p-6 text-center text-xs font-bold text-[#12100E]/60">
                لا توجد تقفيلات مطابقة للتاريخ أو الكاشير المحدد.
              </p>
            ) : (
              filteredClosings.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[#FFFDF9] p-4 text-xs">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-sm font-black">
                      <span>{c.cashierName}</span>
                      <span className="rounded bg-[#D4A43A]/20 px-2 py-0.5 text-[10px] font-black text-[#9C6F14]">
                        {ADMIN_ROLE_LABELS[c.cashierRole] || c.cashierRole}
                      </span>
                      <span className="rounded bg-[#0D0C0B] px-2 py-0.5 text-[10px] text-[#D4A43A]">{c.shiftNumber}</span>
                    </p>
                    <p className="font-mono-num text-[#12100E]/70">
                      {c.date} | أوردرات: {c.hallOrdersCount + c.deliveryOrdersCount} | إجمالي: {formatEgp(c.totalSales, 'ar')} | نسبة المطعم: {formatEgp(c.commissionTotal, 'ar')} | {c.variance >= 0 ? `زيادة: +${formatEgp(c.variance, 'ar')}` : `عجز: ${formatEgp(c.variance, 'ar')}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setPrintClosing(c)} className="inline-flex items-center gap-1 rounded-xl bg-[#0D0C0B] px-3 py-2 font-black text-[#D4A43A]">
                      <Printer className="h-3.5 w-3.5" /> استخراج تقفيلة / طباعة
                    </button>
                    {state.shiftLocks[c.cashierUid]?.locked && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await unlockShift(c.cashierUid);
                          if (res.ok) setMsg(`تم فتح شيفت جديد للكاشير ${c.cashierName}`);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-2 font-black text-[#0D0C0B]"
                      >
                        <Unlock className="h-3.5 w-3.5" /> فتح شيفت جديد
                      </button>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 px-2 py-1 text-[10px] font-bold">
                      <Lock className="h-3 w-3" /> مقفول
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {(printClosing || printVoidReport) && (
        <PosPrintModal
          closing={printClosing}
          voidReport={printVoidReport}
          restaurantName={restaurantSettings.heroTitleAr || 'مطعم النمر'}
          logoUrl={restaurantSettings.logoUrl}
          onClose={() => {
            setPrintClosing(null);
            setPrintVoidReport(null);
          }}
        />
      )}
    </div>
  );
}
