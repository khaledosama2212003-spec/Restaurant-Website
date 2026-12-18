import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import {
  DEFAULT_PAYMENT_GATEWAYS,
  DEFAULT_PERMISSIONS_BY_ROLE,
  DEFAULT_ROLE_PERMISSIONS,
  formatEgp,
} from '../../data/restaurant';
import { useLanguage } from '../../i18n/LanguageContext';
import { useStore } from '../../store/useStore';
import {
  PaymentGatewaysConfig,
  RolePermissionsMatrix,
  RoleSectionKey,
  UserRole,
} from '../../types';
import { apiFetch, safeReadJson } from '../../utils/apiAuth';
import {
  AppDbSettings,
  DEFAULT_DB_SETTINGS,
  fetchDbSettings,
  saveDbSettings,
} from '../../utils/settingsApi';
import { updateTableInDb } from '../../utils/d1Api';
import {
  DEFAULT_POS_PERMISSIONS_BY_ROLE,
  PosUserPermissions,
  resolvePosPermissions,
} from '../../pos/posTypes';
import { downloadReservationsReportExcel } from '../../utils/excelExport';
import { AdminSocialLinksCard } from './AdminSocialLinksCard';

/* ==================== 1. TABLES & DEPOSIT MANAGER ==================== */
export function AdminTablesPanel() {
  const {
    branches,
    tables,
    reservations,
    restaurantSettings,
    setBranchTablesCount,
    updateTableDetails,
    confirmTableDeposit,
    cancelTableReservation,
    updateRestaurantSettings,
    saveConfigToServer,
  } = useStore();
  const { lang, t } = useLanguage();

  const [selectedBranchId, setSelectedBranchId] = useState(branches[0]?.id || 'downtown');
  const branchTables = tables
    .filter((tb) => tb.branchId === selectedBranchId)
    .sort((a, b) => a.tableNumber - b.tableNumber);

  const [countInput, setCountInput] = useState(String(branchTables.length || 10));
  const [availableTablesInput, setAvailableTablesInput] = useState(
    String(restaurantSettings.availableTablesToShow || 10)
  );
  const [depositOn, setDepositOn] = useState(restaurantSettings.requireTableDeposit);
  const [depositAmt, setDepositAmt] = useState(String(restaurantSettings.tableDepositAmount || 100));
  const [depositCustomMessage, setDepositCustomMessage] = useState(
    restaurantSettings.depositCustomMessage || 'برجاء تحويل العربون لتأكيد الحجز'
  );
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState('');
  const [tablesError, setTablesError] = useState('');

  const handleBranchSwitch = (id: string) => {
    setSelectedBranchId(id);
    const cnt = tables.filter((tb) => tb.branchId === id).length;
    setCountInput(String(cnt || 10));
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Tables Count & Deposit Settings */}
        <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <CalendarClock className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('إعدادات طاولات الفرع والعربون', 'Branch Tables & Deposit')}</span>
          </h2>

          <div>
            <label className="mb-1 block text-xs font-bold">{t('اختر الفرع', 'Select Branch')}</label>
            <select
              value={selectedBranchId}
              onChange={(e) => handleBranchSwitch(e.target.value)}
              className="gb-input"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {lang === 'en' ? b.nameEn || b.name : b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-bold">
                {t('عدد الطاولات في الفرع (1 - 1000)', 'Tables Count in Branch (1 - 1000)')}
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                value={countInput}
                onChange={(e) => {
                  setCountInput(e.target.value);
                  setTablesError('');
                }}
                className="gb-input font-mono-num"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setTablesError('');
                const num = Math.round(Number(countInput));
                if (!Number.isFinite(num) || num < 1 || num > 1000) {
                  setTablesError(t('عدد الطاولات يجب أن يكون بين 1 و 1000', 'Tables count must be between 1 and 1000'));
                  return;
                }
                const res = setBranchTablesCount(selectedBranchId, num);
                if (!res.ok) {
                  setTablesError(res.error || t('تعذر تحديث عدد الطاولات.', 'Failed to update tables count.'));
                  return;
                }
                setSavedMsg(t('تم تحديث عدد الطاولات.', 'Tables count updated.'));
                window.setTimeout(() => setSavedMsg(''), 2500);
              }}
              className="min-h-[44px] rounded-xl bg-[#0D0C0B] px-4 text-xs font-extrabold text-[#D4A43A]"
            >
              {t('تطبيق العدد', 'Apply')}
            </button>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-bold">
                {t('عدد الطاولات المتاح للعرض للعملاء (1 - 1000)', 'Available Tables Shown to Customers (1 - 1000)')}
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                value={availableTablesInput}
                onChange={(e) => {
                  setAvailableTablesInput(e.target.value);
                  setTablesError('');
                }}
                className="gb-input font-mono-num"
              />
            </div>
            <button
              type="button"
              onClick={async () => {
                setTablesError('');
                const val = Math.round(Number(availableTablesInput));
                if (!Number.isFinite(val) || val < 1 || val > 1000) {
                  setTablesError(
                    t('عدد الطاولات المعروض للعملاء يجب أن يكون بين 1 و 1000', 'Displayed tables must be between 1 and 1000')
                  );
                  return;
                }
                updateRestaurantSettings({ availableTablesToShow: val });
                const saveRes = await saveConfigToServer({ availableTablesToShow: val });
                if (!saveRes.ok) {
                  setTablesError(saveRes.error || t('تعذر الحفظ على الخادم.', 'Failed to save to server.'));
                  return;
                }
                setSavedMsg(t('تم حفظ عدد الطاولات المعروض.', 'Displayed tables limit saved.'));
                window.setTimeout(() => setSavedMsg(''), 2500);
              }}
              className="min-h-[44px] rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-4 text-xs font-extrabold text-[#12100E]"
            >
              {t('حفظ', 'Save')}
            </button>
          </div>

          <div className="space-y-3 rounded-xl border border-[#D4A43A]/35 bg-[#FAF6EE] p-3.5">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-extrabold text-[#12100E]">
              <input
                type="checkbox"
                checked={depositOn}
                onChange={(e) => setDepositOn(e.target.checked)}
                className="h-4 w-4 accent-[#0D0C0B]"
              />
              <span>{t('تفعيل دفع عربون لحجز الطاولة', 'Require Deposit for Table Booking')}</span>
            </label>

            {depositOn && (
              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold">
                    {t('قيمة العربون (ج.م)', 'Deposit Amount (EGP)')}
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={depositAmt}
                    onChange={(e) => setDepositAmt(e.target.value)}
                    className="gb-input font-mono-num"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold">
                    {t('رسالة دفع العربون للعملاء', 'Custom Deposit Message for Customers')}
                  </label>
                  <textarea
                    rows={2}
                    value={depositCustomMessage}
                    onChange={(e) => setDepositCustomMessage(e.target.value)}
                    className="gb-input resize-none"
                    placeholder={t('برجاء تحويل العربون لتأكيد الحجز', 'Please transfer the deposit to confirm booking')}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={async () => {
                setTablesError('');
                const partial = {
                  requireTableDeposit: depositOn,
                  tableDepositAmount: Math.max(0, Number(depositAmt) || 0),
                  depositCustomMessage: depositCustomMessage.trim() || 'برجاء تحويل العربون لتأكيد الحجز',
                };
                const saveRes = await saveConfigToServer(partial);
                if (!saveRes.ok) {
                  setTablesError(saveRes.error || t('تعذر حفظ إعدادات العربون على الخادم.', 'Failed to save deposit settings.'));
                  return;
                }
                updateRestaurantSettings(partial);
                setSavedMsg(t('تم الحفظ بنجاح', 'Deposit settings saved.'));
                window.setTimeout(() => setSavedMsg(''), 2500);
              }}
              className="rounded-xl bg-[#D4A43A] px-4 py-2 text-xs font-black text-[#0D0C0B]"
            >
              {t('حفظ إعدادات العربون', 'Save Deposit Settings')}
            </button>
          </div>

          {tablesError && <p className="text-xs font-bold text-[#9E1C22]">{tablesError}</p>}
          {savedMsg && <p className="text-xs font-bold text-[#1B6B3A]">{savedMsg}</p>}
        </div>

        {/* Tables Grid Editor */}
        <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
          <h3 className="text-base font-black text-[#12100E]">
            {t('خريطة الطاولات', 'Branch Tables')} ({branchTables.length})
          </h3>
          <div className="grid max-h-[480px] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
            {branchTables.map((tb) => {
              const isAvail = tb.status === 'available';
              return (
                <div
                  key={tb.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs ${
                    isAvail
                      ? 'border-[#1B6B3A]/30 bg-[#1B6B3A]/6'
                      : 'border-[#9E1C22]/30 bg-[#9E1C22]/8'
                  }`}
                >
                  <span className="font-mono-num font-black">
                    {t(`طاولة ${tb.tableNumber}`, `Table #${tb.tableNumber}`)}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      setTablesError('');
                      const nextStatus = isAvail ? 'reserved' : 'available';
                      const res = await updateTableInDb(tb.id, {
                        branch_id: tb.branchId,
                        table_number: tb.tableNumber,
                        name: `طاولة ${tb.tableNumber}`,
                        status: nextStatus,
                      });
                      if (!res.ok) {
                        setTablesError(res.error || t('فشل تحديث الطاولة في قاعدة البيانات.', 'Failed to update table.'));
                        return;
                      }
                      updateTableDetails(tb.id, { status: nextStatus });
                      setSavedMsg(t('تم الحفظ بنجاح', 'Table updated.'));
                      window.setTimeout(() => setSavedMsg(''), 2000);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-black text-white ${
                      isAvail ? 'bg-[#1B6B3A]' : 'bg-[#9E1C22]'
                    }`}
                  >
                    {isAvail ? t('متاحة', 'Free') : t('محجوزة', 'Busy')}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* All Table Reservations */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-[#12100E]">
            {t('كل حجوزات الطاولات', 'All Table Reservations')} ({reservations.length})
          </h3>
          {reservations.length > 0 && (
            <button
              type="button"
              onClick={() => downloadReservationsReportExcel(reservations, lang)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-2 text-xs font-extrabold text-[#D4A43A]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('تصدير Excel', 'Export Excel')}</span>
            </button>
          )}
        </div>
        {reservations.length === 0 ? (
          <p className="py-4 text-xs text-[#12100E]/55">
            {t('لا توجد حجوزات طاولات حتى الآن.', 'No reservations recorded yet.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {reservations.map((res) => (
              <div
                key={res.id}
                className="space-y-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num font-black text-[#9C6F14]">
                    {res.code} · {res.customerName}
                  </span>
                  <span className="font-bold">
                    {res.status === 'confirmed'
                      ? t('مؤكد', 'Confirmed')
                      : res.status === 'cancelled'
                      ? t('ملغي', 'Cancelled')
                      : t('بانتظار العربون', 'Awaiting Deposit')}
                  </span>
                </div>
                <p className="text-[#12100E]/80">
                  {res.branchName} · {t(`طاولة #${res.tableNumber}`, `Table #${res.tableNumber}`)} ·{' '}
                  {res.date} {res.time}
                </p>
                <div className="flex flex-wrap gap-2 text-[11px] font-bold text-[#12100E]/75">
                  <span className="rounded bg-white px-2 py-0.5 border border-[#12100E]/10">
                    {t('عدد الأفراد:', 'Party:')} {res.partySize}
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 border border-[#12100E]/10">
                    {t('عدد الطاولات:', 'Tables:')} {res.tableCount || 1}
                  </span>
                  <span className="font-mono-num rounded bg-white px-2 py-0.5 border border-[#12100E]/10">
                    📞 {res.customerPhone}
                  </span>
                  {res.extraPhone && (
                    <span className="font-mono-num rounded bg-white px-2 py-0.5 border border-[#12100E]/10">
                      {t('إضافي:', 'Extra:')} {res.extraPhone}
                    </span>
                  )}
                  {res.whatsappNumber && (
                    <a
                      href={`https://wa.me/${res.whatsappNumber.replace(/[^\d]/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono-num rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-emerald-800"
                    >
                      WhatsApp: {res.whatsappNumber}
                    </a>
                  )}
                </div>
                {res.notes && (
                  <p className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#12100E]/80">
                    📝 {res.notes}
                  </p>
                )}
                {res.requireDeposit && (
                  <div className="space-y-1.5 rounded-lg border border-[#D4A43A]/30 bg-white p-2.5 text-[11px]">
                    <p className="font-black text-[#9C6F14]">
                      {t('تفاصيل العربون:', 'Deposit Details:')} {formatEgp(res.depositAmount, lang)}
                      {res.depositPaymentMethod ? ` · ${res.depositPaymentMethod}` : ''}
                    </p>
                    {(res.depositSenderName || res.depositSenderPhone) && (
                      <p className="font-bold text-[#12100E]/75">
                        {res.depositSenderName && <span>{res.depositSenderName} · </span>}
                        {res.depositSenderPhone && <span className="font-mono-num">{res.depositSenderPhone}</span>}
                      </p>
                    )}
                    {res.depositProofUrl && (
                      <button
                        type="button"
                        onClick={() => setProofPreviewUrl(res.depositProofUrl || null)}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#12100E]/15 bg-[#FAF6EE] px-2.5 py-1 font-extrabold text-[#12100E]"
                      >
                        <img
                          src={res.depositProofUrl}
                          alt="Proof"
                          className="h-6 w-6 rounded object-cover"
                        />
                        <span>{t('عرض إيصال العربون', 'View Deposit Receipt')}</span>
                      </button>
                    )}
                  </div>
                )}
                {res.status !== 'cancelled' && (
                  <div className="flex gap-2">
                    {res.status === 'awaiting_deposit' && (
                      <button
                        type="button"
                        onClick={() => confirmTableDeposit(res.id)}
                        className="rounded-lg bg-[#0D0C0B] px-3 py-1.5 text-[11px] font-extrabold text-[#D4A43A]"
                      >
                        {t('تأكيد العربون', 'Confirm Deposit')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => cancelTableReservation(res.id)}
                      className="rounded-lg border border-[#9E1C22]/30 px-3 py-1.5 text-[11px] font-extrabold text-[#9E1C22]"
                    >
                      {t('إلغاء وإتاحة الطاولة', 'Cancel & Free Table')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {proofPreviewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setProofPreviewUrl(null)}
        >
          <div className="relative max-w-lg rounded-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setProofPreviewUrl(null)}
              className="mb-2 rounded-lg bg-[#0D0C0B] px-3 py-1 text-xs font-bold text-[#D4A43A]"
            >
              {t('إغلاق', 'Close')}
            </button>
            <img src={proofPreviewUrl} alt="Deposit Proof" className="max-h-[75vh] w-auto rounded-xl object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== 1B. DEDICATED WHATSAPP SETTINGS PANEL ==================== */
export function AdminWhatsappSettingsPanel() {
  const { updateRestaurantSettings } = useStore();
  const { t } = useLanguage();
  const [waNumber, setWaNumber] = useState('');
  const [waLoading, setWaLoading] = useState(true);
  const [waSaving, setWaSaving] = useState(false);
  const [waMsg, setWaMsg] = useState('');
  const [waErr, setWaErr] = useState('');

  useEffect(() => {
    let active = true;
    void fetchDbSettings()
      .then((res) => {
        if (!active) return;
        if (res.ok && res.settings) {
          setWaNumber(res.settings.whatsapp_number || '');
        } else {
          setWaErr(res.error || t('تعذر تحميل رقم الواتساب من قاعدة البيانات.', 'Failed to load WhatsApp number.'));
        }
      })
      .finally(() => {
        if (active) setWaLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const cleanDigits = waNumber.replace(/[\s+()-]/g, '').replace(/[^\d]/g, '');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaMsg('');
    setWaErr('');
    const trimmed = waNumber.trim();
    const digits = trimmed.replace(/[\s+()-]/g, '').replace(/[^\d]/g, '');
    if (digits.length < 8) {
      setWaErr(t('يرجى إدخال رقم واتساب صحيح.', 'Invalid WhatsApp number.'));
      return;
    }
    setWaSaving(true);
    try {
      const dbRes = await saveDbSettings({ key: 'whatsapp_number', value: trimmed });
      if (!dbRes.ok) {
        setWaErr(dbRes.error || t('فشل حفظ رقم الواتساب في قاعدة البيانات.', 'Failed to save WhatsApp number.'));
        return;
      }
      updateRestaurantSettings({ whatsappNumber: trimmed });
      setWaMsg(t('تم الحفظ بنجاح', 'WhatsApp number saved!'));
      window.setTimeout(() => setWaMsg(''), 3500);
    } finally {
      setWaSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-6"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#25D366]/15 text-[#1B6B3A]">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-[#12100E]">
              {t('إعدادات الواتساب', 'WhatsApp Settings')}
            </h2>
            <p className="text-xs text-[#12100E]/65">
              {t(
                'أي رقم يتم حفظه هنا تُرسل إليه تلقائياً جميع طلبات الشراء وحجوزات الطاولات وأيقونات الواتساب أعلى وأسفل الموقع.',
                'All customer orders, table bookings, and top/bottom WhatsApp icons automatically use this number.'
              )}
            </p>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-extrabold text-[#12100E]">
            {t('رقم الواتساب للطلبات والحجوزات', 'WhatsApp Number for Orders & Bookings')}
          </label>
          <input
            type="tel"
            dir="ltr"
            required
            value={waNumber}
            onChange={(e) => setWaNumber(e.target.value)}
            placeholder="+201012345678"
            className="gb-input font-mono-num text-left"
          />
          <p className="mt-1.5 text-[11px] font-medium text-[#12100E]/60">
            {t(
              'يُفضّل كتابة الرقم بكود الدولة (مثال: +201012345678). يتم إزالة علامة + والمسافات تلقائياً عند إنشاء رابط wa.me.',
              'Enter with country code (e.g., +201012345678). + and spaces are stripped automatically for wa.me links.'
            )}
          </p>
        </div>

        {cleanDigits && (
          <div className="rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] px-4 py-2.5 text-xs">
            <span className="font-bold text-[#12100E]/65">
              {t('معاينة رابط الواتساب المباشر:', 'Live wa.me link preview:')}{' '}
            </span>
            <span dir="ltr" className="font-mono-num font-black text-[#1B6B3A]">
              https://wa.me/{cleanDigits}
            </span>
          </div>
        )}

        {waErr && <p className="text-xs font-extrabold text-[#9E1C22]">{waErr}</p>}
        {waMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{waMsg}</p>}

        <button
          type="submit"
          disabled={waSaving || waLoading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#D4A43A] px-6 py-3 text-xs font-black text-[#0D0C0B] hover:bg-[#E5B84B] disabled:opacity-60"
        >
          {(waSaving || waLoading) && <Loader2 className="h-4 w-4 animate-spin" />}
          {waSaving ? t('جاري الحفظ...', 'Saving...') : t('حفظ رقم الواتساب', 'Save WhatsApp Number')}
        </button>
      </form>
    </div>
  );
}

/* ==================== 2. SETTINGS PANEL: HOTLINES, PAYMENTS, DELIVERY ZONES, HOURS, SOCIAL ==================== */
const WEEK_DAYS = [
  { id: 0, ar: 'الأحد', en: 'Sun' },
  { id: 1, ar: 'الإثنين', en: 'Mon' },
  { id: 2, ar: 'الثلاثاء', en: 'Tue' },
  { id: 3, ar: 'الأربعاء', en: 'Wed' },
  { id: 4, ar: 'الخميس', en: 'Thu' },
  { id: 5, ar: 'الجمعة', en: 'Fri' },
  { id: 6, ar: 'السبت', en: 'Sat' },
];

interface AdminSettingsOpsPanelProps {
  onCredentialsUpdated?: () => void;
}

export function AdminSettingsOpsPanel({ onCredentialsUpdated }: AdminSettingsOpsPanelProps = {}) {
  const {
    currentUser,
    branches,
    deliveryZones,
    restaurantSettings,
    changeAdminCredentials,
    updateRestaurantSettings,
    addDeliveryZone,
    updateDeliveryZone,
    deleteDeliveryZone,
    saveConfigToServer,
    saveGoogleOAuthSettings,
  } = useStore();
  const { lang, t } = useLanguage();

  // Core Restaurant Settings persisted directly in D1 `settings` table
  const [dbSettings, setDbSettings] = useState<AppDbSettings>(DEFAULT_DB_SETTINGS);
  const [dbLoading, setDbLoading] = useState(true);
  const [dbSaving, setDbSaving] = useState(false);
  const [dbMsg, setDbMsg] = useState('');
  const [dbErr, setDbErr] = useState('');

  // Payment methods & numbers
  const [vfNumber, setVfNumber] = useState(restaurantSettings.vodafoneCashNumber);
  const [instaNumber, setInstaNumber] = useState(restaurantSettings.instaPayNumber);
  const [payToggles, setPayToggles] = useState(restaurantSettings.paymentMethods);
  const [orderPrefix, setOrderPrefix] = useState(restaurantSettings.orderNumberPrefix || 'NIMR');
  const [prefixMsg, setPrefixMsg] = useState('');
  const [prefixErr, setPrefixErr] = useState('');

  // Online Payment Gateways (Paymob + Fawry)
  const [gatewaysConfig, setGatewaysConfig] = useState<PaymentGatewaysConfig>(
    restaurantSettings.paymentGateways || DEFAULT_PAYMENT_GATEWAYS
  );
  const [secretsStatus, setSecretsStatus] = useState<{
    paymobApiKey?: boolean;
    paymobHmac?: boolean;
    fawrySecurityKey?: boolean;
  }>({});
  const [paymobApiKey, setPaymobApiKey] = useState('');
  const [paymobHmac, setPaymobHmac] = useState('');
  const [fawrySecurityKey, setFawrySecurityKey] = useState('');
  const [gwSaving, setGwSaving] = useState(false);
  const [gwMsg, setGwMsg] = useState('');
  const [gwErr, setGwErr] = useState('');

  // Working Hours
  const [openTime, setOpenTime] = useState(restaurantSettings.workingHours.openTime);
  const [closeTime, setCloseTime] = useState(restaurantSettings.workingHours.closeTime);
  const [daysOff, setDaysOff] = useState<number[]>(restaurantSettings.workingHours.daysOff || []);

  // Google OAuth Settings
  const [googleClientIdInput, setGoogleClientIdInput] = useState(
    restaurantSettings.dbGoogleClientId || restaurantSettings.googleClientId || ''
  );
  const [googleClientSecretInput, setGoogleClientSecretInput] = useState('');
  const [showGoogleSecret, setShowGoogleSecret] = useState(false);
  const [googleSaving, setGoogleSaving] = useState(false);
  const [googleMsg, setGoogleMsg] = useState('');
  const [googleErr, setGoogleErr] = useState('');
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);

  // Admin Account Credentials Update
  const [currentAdminEmail, setCurrentAdminEmail] = useState(currentUser?.email || '');
  const [newAdminEmail, setNewAdminEmail] = useState(currentUser?.email || '');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [credSaving, setCredSaving] = useState(false);
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');

  useEffect(() => {
    let active = true;
    void apiFetch('/api/admin/credentials')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; email?: string } | null) => {
        if (active && data?.ok && data.email) {
          setCurrentAdminEmail(data.email);
          setNewAdminEmail((prev) => prev || data.email || '');
        }
      })
      .catch(() => {});

    void apiFetch('/api/admin/payment-gateways')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            gateways?: PaymentGatewaysConfig;
            secretsConfigured?: Record<string, boolean>;
          } | null
        ) => {
          if (active && data?.ok) {
            if (data.gateways) setGatewaysConfig(data.gateways);
            if (data.secretsConfigured) setSecretsStatus(data.secretsConfigured);
          }
        }
      )
      .catch(() => {});

    void fetchDbSettings()
      .then((res) => {
        if (!active) return;
        if (res.ok && res.settings) {
          setDbSettings(res.settings);
          if (res.settings.vodafone_cash_number) setVfNumber(res.settings.vodafone_cash_number);
          if (res.settings.instapay_handle) setInstaNumber(res.settings.instapay_handle);
        } else {
          setDbErr(res.error || 'تعذر تحميل الإعدادات من قاعدة البيانات.');
        }
      })
      .finally(() => {
        if (active) setDbLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // New Delivery Zone
  const [zName, setZName] = useState('');
  const [zNameEn, setZNameEn] = useState('');
  const [zBranch, setZBranch] = useState('all');
  const [zFee, setZFee] = useState('25');
  const [zMin, setZMin] = useState('0');
  const [zTime, setZTime] = useState('35 - 45 دقيقة');
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsErr, setSettingsErr] = useState('');

  const handleSaveDbSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setDbMsg('');
    setDbErr('');
    setDbSaving(true);
    try {
      const payload: Partial<AppDbSettings> = {
        whatsapp_number: dbSettings.whatsapp_number.trim(),
        restaurant_name: dbSettings.restaurant_name.trim(),
        restaurant_address: dbSettings.restaurant_address.trim(),
        restaurant_phone: dbSettings.restaurant_phone.trim(),
        logo_url: dbSettings.logo_url.trim(),
        delivery_fee: dbSettings.delivery_fee.trim(),
        min_order: dbSettings.min_order.trim(),
        restaurant_commission_percent: dbSettings.restaurant_commission_percent.trim(),
        payment_gateway_active: dbSettings.payment_gateway_active,
        working_hours: dbSettings.working_hours.trim(),
      };
      const res = await saveDbSettings(payload);
      if (!res.ok) {
        setDbErr(res.error || 'فشل حفظ الإعدادات في قاعدة البيانات.');
        return;
      }
      if (res.settings) {
        setDbSettings(res.settings);
        updateRestaurantSettings({
          whatsappNumber: res.settings.whatsapp_number,
          heroTitleAr: res.settings.restaurant_name,
          hotline: res.settings.restaurant_phone,
          logoUrl: res.settings.logo_url || undefined,
        });
      }
      setDbMsg('تم الحفظ بنجاح');
      window.setTimeout(() => setDbMsg(''), 3500);
    } finally {
      setDbSaving(false);
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg('');
    setSettingsErr('');
    const partial = {
      vodafoneCashNumber: vfNumber.trim(),
      instaPayNumber: instaNumber.trim(),
      paymentMethods: payToggles,
      workingHours: {
        openTime,
        closeTime,
        daysOff,
        allowPreOrders: true,
      },
    };
    const [serverRes, dbRes] = await Promise.all([
      saveConfigToServer(partial),
      saveDbSettings({
        vodafone_cash_number: vfNumber.trim(),
        instapay_handle: instaNumber.trim(),
        working_hours: `${openTime} - ${closeTime}`,
      }),
    ]);
    if (!serverRes.ok || !dbRes.ok) {
      setSettingsErr(
        serverRes.error || dbRes.error || t('تعذر حفظ الإعدادات على الخادم.', 'Failed to save settings on server.')
      );
      return;
    }
    updateRestaurantSettings(partial);
    setDbSettings((prev) => ({
      ...prev,
      vodafone_cash_number: vfNumber.trim(),
      instapay_handle: instaNumber.trim(),
      working_hours: `${openTime} - ${closeTime}`,
    }));
    setSettingsMsg(t('تم الحفظ بنجاح', 'Payment & working hours settings saved!'));
    window.setTimeout(() => setSettingsMsg(''), 3000);
  };

  const handleSavePrefix = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrefixMsg('');
    setPrefixErr('');
    const clean = orderPrefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) || 'ORD';
    setOrderPrefix(clean);
    const serverRes = await saveConfigToServer({ orderNumberPrefix: clean });
    if (!serverRes.ok) {
      setPrefixErr(serverRes.error || t('تعذر حفظ بادئة رقم الطلب.', 'Failed to save order prefix.'));
      return;
    }
    updateRestaurantSettings({ orderNumberPrefix: clean });
    setPrefixMsg(t('تم حفظ بادئة رقم الطلب بنجاح.', 'Order prefix saved.'));
    window.setTimeout(() => setPrefixMsg(''), 2500);
  };

  const handleSaveGateways = async (e: React.FormEvent) => {
    e.preventDefault();
    setGwMsg('');
    setGwErr('');
    setGwSaving(true);
    try {
      const payload = {
        cash: payToggles.cash,
        vodafone_cash: payToggles.vodafone_cash,
        instapay: payToggles.instapay,
        online_card: payToggles.online_card,
        paymob: {
          ...gatewaysConfig.paymob,
          ...(paymobApiKey.trim() ? { apiKey: paymobApiKey.trim() } : {}),
          ...(paymobHmac.trim() ? { hmac: paymobHmac.trim() } : {}),
        },
        fawry: {
          ...gatewaysConfig.fawry,
          ...(fawrySecurityKey.trim() ? { securityKey: fawrySecurityKey.trim() } : {}),
        },
      };
      const res = await apiFetch('/api/admin/payment-gateways', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        gateways?: PaymentGatewaysConfig;
        secretsConfigured?: Record<string, boolean>;
      };
      if (!res.ok || !data.ok) {
        setGwErr(data.error || t('تعذر حفظ إعدادات بوابات الدفع.', 'Failed to save payment gateways.'));
        return;
      }
      if (data.gateways) {
        setGatewaysConfig(data.gateways);
        updateRestaurantSettings({ paymentGateways: data.gateways });
      }
      if (data.secretsConfigured) {
        setSecretsStatus(data.secretsConfigured);
      }
      setPaymobApiKey('');
      setPaymobHmac('');
      setFawrySecurityKey('');
      setGwMsg(t('تم حفظ وتشفير إعدادات بوابات الدفع بنجاح.', 'Payment gateways saved securely!'));
      window.setTimeout(() => setGwMsg(''), 3000);
    } catch {
      setGwErr(t('حدث خطأ في الاتصال بالخادم.', 'Network error while saving gateways.'));
    } finally {
      setGwSaving(false);
    }
  };

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg('');
    setPassErr('');

    const cleanEmail = newAdminEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setPassErr(t('يرجى إدخال بريد إلكتروني صحيح.', 'Please enter a valid email address.'));
      return;
    }
    if (newPass.length < 8) {
      setPassErr(t('كلمة السر الجديدة يجب أن تكون 8 أحرف على الأقل.', 'New password must be at least 8 characters.'));
      return;
    }
    if (newPass !== confirmPass) {
      setPassErr(t('كلمتا المرور غير متطابقتين.', 'Passwords do not match.'));
      return;
    }

    setCredSaving(true);
    try {
      const res = await changeAdminCredentials({
        currentPassword: curPass,
        newEmail: cleanEmail,
        newPassword: newPass,
        confirmPassword: confirmPass,
      });
      if (!res.ok) {
        setPassErr(res.error || t('تعذر تحديث بيانات الإدارة.', 'Failed to update admin credentials.'));
        return;
      }
      setPassMsg(res.message || 'تم تغيير باسورد الإدارة بنجاح، سجل دخولك من جديد');
      if (onCredentialsUpdated) {
        onCredentialsUpdated();
      }
    } finally {
      setCredSaving(false);
    }
  };

  const handleSaveGoogleOAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setGoogleMsg('');
    setGoogleErr('');
    setGoogleSaving(true);
    try {
      const res = await saveGoogleOAuthSettings({
        clientId: googleClientIdInput.trim(),
        clientSecret: googleClientSecretInput.trim() || undefined,
      });
      if (!res.ok) {
        setGoogleErr(res.error || t('تعذر حفظ إعدادات جوجل.', 'Failed to save Google settings.'));
        return;
      }
      setGoogleClientSecretInput('');
      setGoogleMsg(t('تم حفظ إعدادات تسجيل الدخول بجوجل بنجاح.', 'Google Login settings saved!'));
      window.setTimeout(() => setGoogleMsg(''), 3500);
    } finally {
      setGoogleSaving(false);
    }
  };

  const handleClearDbGoogleOAuth = async () => {
    setGoogleMsg('');
    setGoogleErr('');
    setGoogleSaving(true);
    try {
      const res = await saveGoogleOAuthSettings({
        clientId: '',
        clearSecret: true,
      });
      if (!res.ok) {
        setGoogleErr(res.error || t('تعذر مسح مفاتيح القاعدة.', 'Failed to clear DB Google keys.'));
        return;
      }
      setGoogleClientIdInput('');
      setGoogleClientSecretInput('');
      setGoogleMsg(t('تم مسح المفاتيح المحفوظة في قاعدة البيانات.', 'Cleared database Google keys.'));
      window.setTimeout(() => setGoogleMsg(''), 3500);
    } finally {
      setGoogleSaving(false);
    }
  };

  const googleCallbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/auth/google/callback` : '/api/auth/google/callback';

  const handleAddZone = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addDeliveryZone({
      name: zName,
      nameEn: zNameEn,
      branchId: zBranch,
      deliveryFee: Number(zFee) || 0,
      minOrder: Number(zMin) || 0,
      deliveryTime: zTime || '35 - 45 دقيقة',
      isActive: true,
    });
    if (res.ok) {
      setZName('');
      setZNameEn('');
    }
  };

  const toggleDayOff = (dayId: number) => {
    setDaysOff((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  };

  return (
    <div className="space-y-6">
      {/* Core D1 Settings Form (loads from GET /api/settings, saves via POST /api/settings) */}
      <form
        onSubmit={handleSaveDbSettings}
        className="space-y-4 rounded-2xl border-2 border-[#D4A43A]/45 bg-[#FFFDF9] p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-[#12100E]">
              {t('إعدادات المطعم الأساسية (قاعدة البيانات D1)', 'Core Restaurant Settings (D1 Database)')}
            </h2>
            <p className="text-[11px] font-bold text-[#12100E]/60">
              {t(
                'يتم تحميل هذه البيانات مباشرة من قاعدة البيانات وحفظها بشكل دائم.',
                'Loaded directly from database and persisted permanently.'
              )}
            </p>
          </div>
          {dbLoading && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('جاري التحميل...', 'Loading...')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('رقم الواتساب', 'WhatsApp Number')}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={dbSettings.whatsapp_number}
              onChange={(e) => setDbSettings((p) => ({ ...p, whatsapp_number: e.target.value }))}
              placeholder="01034285561"
              className="gb-input font-mono-num text-left"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('اسم المطعم', 'Restaurant Name')}
            </label>
            <input
              type="text"
              value={dbSettings.restaurant_name}
              onChange={(e) => setDbSettings((p) => ({ ...p, restaurant_name: e.target.value }))}
              className="gb-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('رقم الموبايل / الخط الساخن', 'Phone / Hotline')}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={dbSettings.restaurant_phone}
              onChange={(e) => setDbSettings((p) => ({ ...p, restaurant_phone: e.target.value }))}
              className="gb-input font-mono-num text-left"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">
              {t('عنوان المطعم', 'Restaurant Address')}
            </label>
            <input
              type="text"
              value={dbSettings.restaurant_address}
              onChange={(e) => setDbSettings((p) => ({ ...p, restaurant_address: e.target.value }))}
              className="gb-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('مواعيد العمل', 'Working Hours')}
            </label>
            <input
              type="text"
              dir="ltr"
              value={dbSettings.working_hours}
              onChange={(e) => setDbSettings((p) => ({ ...p, working_hours: e.target.value }))}
              placeholder="11:00 - 02:00"
              className="gb-input text-left"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">
              {t('رابط اللوجو', 'Logo URL')}
            </label>
            <input
              type="text"
              dir="ltr"
              value={dbSettings.logo_url}
              onChange={(e) => setDbSettings((p) => ({ ...p, logo_url: e.target.value }))}
              placeholder="/api/image/..."
              className="gb-input text-left"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('بوابة الدفع المفعلة', 'Active Payment Gateway')}
            </label>
            <select
              value={dbSettings.payment_gateway_active || 'manual'}
              onChange={(e) => setDbSettings((p) => ({ ...p, payment_gateway_active: e.target.value }))}
              className="gb-input"
            >
              <option value="manual">{t('يدوي (كاش / تحويل)', 'Manual (Cash / Transfer)')}</option>
              <option value="paymob">Paymob</option>
              <option value="fawry">Fawry</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('سعر التوصيل الافتراضي (ج)', 'Default Delivery Fee (EGP)')}
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={dbSettings.delivery_fee}
              onChange={(e) => setDbSettings((p) => ({ ...p, delivery_fee: e.target.value }))}
              className="gb-input font-mono-num"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('الحد الأدنى للطلب (ج)', 'Minimum Order (EGP)')}
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={dbSettings.min_order}
              onChange={(e) => setDbSettings((p) => ({ ...p, min_order: e.target.value }))}
              className="gb-input font-mono-num"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('نسبة المطعم (%)', 'Restaurant Commission (%)')}
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={dbSettings.restaurant_commission_percent}
              onChange={(e) => setDbSettings((p) => ({ ...p, restaurant_commission_percent: e.target.value }))}
              className="gb-input font-mono-num"
            />
          </div>
        </div>

        {dbMsg && (
          <p className="rounded-xl bg-[#1B6B3A]/10 px-4 py-2 text-xs font-black text-[#1B6B3A]">
            {dbMsg}
          </p>
        )}
        {dbErr && (
          <p className="rounded-xl bg-[#9E1C22]/10 px-4 py-2 text-xs font-black text-[#9E1C22]">
            {dbErr}
          </p>
        )}

        <button
          type="submit"
          disabled={dbSaving || dbLoading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-8 py-3 text-xs font-black text-[#D4A43A] hover:bg-[#1E1B18] disabled:opacity-60"
        >
          {dbSaving && <Loader2 className="h-4 w-4 animate-spin" />}
          {dbSaving ? t('جاري الحفظ...', 'Saving...') : t('حفظ الإعدادات الأساسية', 'Save Core Settings')}
        </button>
      </form>

      <form onSubmit={handleSaveGeneral} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Payments & Wallets */}
        <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <CreditCard className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('طرق الدفع وأرقام المحافظ الإلكترونية', 'Payment Methods & Electronic Wallets')}</span>
          </h2>

          <div className="space-y-3 border-t border-[#12100E]/10 pt-3">
            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              {[
                { key: 'cash' as const, label: t('كاش عند الاستلام', 'Cash on Delivery') },
                { key: 'vodafone_cash' as const, label: t('فودافون كاش', 'Vodafone Cash') },
                { key: 'instapay' as const, label: t('إنستا باي', 'InstaPay') },
                { key: 'online_card' as const, label: t('دفع بالفيزا أونلاين', 'Online Card') },
              ].map((pm) => (
                <label
                  key={pm.key}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={payToggles[pm.key]}
                    onChange={(e) =>
                      setPayToggles((prev) => ({ ...prev, [pm.key]: e.target.checked }))
                    }
                    className="accent-[#0D0C0B]"
                  />
                  <span>{pm.label}</span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold">
                  {t('رقم فودافون كاش', 'Vodafone Cash Number')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={vfNumber}
                  onChange={(e) => setVfNumber(e.target.value)}
                  className="gb-input font-mono-num text-left"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">
                  {t('رقم إنستا باي', 'InstaPay Number')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={instaNumber}
                  onChange={(e) => setInstaNumber(e.target.value)}
                  className="gb-input font-mono-num text-left"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Working Hours & Social Links */}
        <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <Clock className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('مواعيد العمل الرسمية', 'Working Hours')}</span>
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold">{t('وقت الفتح', 'Open Time')}</label>
              <input
                type="time"
                value={openTime}
                onChange={(e) => setOpenTime(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">{t('وقت الإغلاق', 'Close Time')}</label>
              <input
                type="time"
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-bold">{t('أيام الإجازة (إن وجدت):', 'Days Off:')}</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_DAYS.map((d) => {
                const off = daysOff.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDayOff(d.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                      off
                        ? 'bg-[#9E1C22] text-white'
                        : 'border border-[#12100E]/12 bg-[#FAF6EE] text-[#12100E]'
                    }`}
                  >
                    {lang === 'en' ? d.en : d.ar}
                  </button>
                );
              })}
            </div>
          </div>

        </div>

        <div className="lg:col-span-12">
          {settingsMsg && <p className="mb-2 text-xs font-extrabold text-[#1B6B3A]">{settingsMsg}</p>}
          {settingsErr && <p className="mb-2 text-xs font-extrabold text-[#9E1C22]">{settingsErr}</p>}
          {prefixErr && <p className="mb-2 text-xs font-extrabold text-[#9E1C22]">{prefixErr}</p>}
          <button
            type="submit"
            className="rounded-xl bg-[#D4A43A] px-8 py-3 text-xs font-black text-[#0D0C0B] hover:bg-[#E5B84B]"
          >
            {t('حفظ الإعدادات', 'Save Settings')}
          </button>
        </div>
      </form>

      {/* Social Media Links & Toggles (Admin > الإعدادات > التواصل الاجتماعي) */}
      <AdminSocialLinksCard />

      {/* Delivery Zones Manager */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleAddZone}
          className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-5"
        >
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <MapPin className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('إضافة منطقة توصيل جديدة', 'Add Delivery Zone')}</span>
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={zName}
              onChange={(e) => setZName(e.target.value)}
              placeholder={t('اسم المنطقة (عربي) *', 'Zone Name (AR) *')}
              className="gb-input"
            />
            <input
              type="text"
              dir="ltr"
              value={zNameEn}
              onChange={(e) => setZNameEn(e.target.value)}
              placeholder="Zone Name (EN)"
              className="gb-input text-left"
            />
          </div>
          <select value={zBranch} onChange={(e) => setZBranch(e.target.value)} className="gb-input">
            <option value="all">{t('متاح لكل الفروع', 'All Branches')}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {lang === 'en' ? b.nameEn || b.name : b.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-bold">{t('سعر التوصيل', 'Fee')}</label>
              <input
                type="number"
                min={0}
                value={zFee}
                onChange={(e) => setZFee(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">
                {t('الحد الأدنى (اختياري - لا يمنع الطلب)', 'Min Order (Optional, non-blocking)')}
              </label>
              <input
                type="number"
                min={0}
                value={zMin}
                onChange={(e) => setZMin(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold">{t('المدة', 'ETA')}</label>
              <input
                type="text"
                value={zTime}
                onChange={(e) => setZTime(e.target.value)}
                className="gb-input"
              />
            </div>
          </div>
          <p className="text-[11px] font-semibold text-[#1B6B3A]">
            {t('الحد الأدنى اختياري وغير مانع للطلب.', 'Minimum order is informational only and does not block checkout.')}
          </p>
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0D0C0B] py-2.5 text-xs font-extrabold text-[#D4A43A]"
          >
            <Plus className="h-4 w-4" />
            <span>{t('إضافة المنطقة', 'Add Zone')}</span>
          </button>
        </form>

        <div className="space-y-2.5 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
          <h3 className="text-base font-black text-[#12100E]">
            {t('مناطق التوصيل المسجلة', 'Delivery Zones')} ({deliveryZones.length})
          </h3>
          <div className="space-y-2">
            {deliveryZones.map((zone) => (
              <div
                key={zone.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3 text-xs"
              >
                <div>
                  <p className="font-black text-[#12100E]">
                    {lang === 'en' ? zone.nameEn || zone.name : zone.name}
                  </p>
                  <p className="text-[11px] text-[#12100E]/65">
                    {t('التوصيل:', 'Fee:')} {formatEgp(zone.deliveryFee, lang)} · {zone.deliveryTime}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateDeliveryZone(zone.id, { isActive: !zone.isActive })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-black ${
                      zone.isActive ? 'bg-[#1B6B3A] text-white' : 'bg-[#9E1C22] text-white'
                    }`}
                  >
                    {zone.isActive ? t('متاح', 'Active') : t('مغلق', 'Closed')}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteDeliveryZone(zone.id)}
                    className="rounded-lg border border-[#12100E]/15 bg-white p-1.5 text-[#9E1C22]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Order Number Prefix (#25) */}
      <form
        onSubmit={handleSavePrefix}
        className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
      >
        <h2 className="text-base font-black text-[#12100E]">
          {t('بادئة رقم الطلب (Order Prefix)', 'Order Number Prefix')}
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-bold">
              {t('البادئة المختصرة (مثال: NIMR أو ORD)', 'Short Prefix (e.g. NIMR or ORD)')}
            </label>
            <input
              type="text"
              dir="ltr"
              maxLength={8}
              value={orderPrefix}
              onChange={(e) => setOrderPrefix(e.target.value.toUpperCase())}
              className="gb-input font-mono-num text-left uppercase"
            />
          </div>
          <div className="rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] px-4 py-2.5 text-xs font-bold">
            {t('معاينة:', 'Preview:')}{' '}
            <span dir="ltr" className="font-mono-num font-black text-[#9C6F14]">
              {(orderPrefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'ORD')}_1001
            </span>
          </div>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-[#D4A43A] px-5 text-xs font-black text-[#0D0C0B]"
          >
            {t('حفظ البادئة', 'Save Prefix')}
          </button>
        </div>
        {prefixMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{prefixMsg}</p>}
      </form>

      {/* Online Payment Gateways Configuration (#7) */}
      <form
        onSubmit={handleSaveGateways}
        className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
      >
        <div>
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <CreditCard className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('بوابات الدفع الإلكتروني أونلاين', 'Online Payment Gateways')}</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#12100E]/65">
            {t(
              'المفاتيح السرية تُحفظ بشكل آمن على الخادم فقط ولا تُعرض مرة أخرى.',
              'Secret keys are stored server-side only and never returned to the browser.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">

          {/* Paymob */}
          <div className="space-y-2.5 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] p-4 text-xs">
            <div className="flex items-center justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 font-black text-[#12100E]">
                <input
                  type="checkbox"
                  checked={gatewaysConfig.paymob.enabled}
                  onChange={(e) =>
                    setGatewaysConfig((prev) => ({
                      ...prev,
                      paymob: { ...prev.paymob, enabled: e.target.checked },
                    }))
                  }
                  className="accent-[#0D0C0B]"
                />
                <span>Paymob (باي موب)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold">
                <input
                  type="checkbox"
                  checked={gatewaysConfig.paymob.testMode}
                  onChange={(e) =>
                    setGatewaysConfig((prev) => ({
                      ...prev,
                      paymob: { ...prev.paymob, testMode: e.target.checked },
                    }))
                  }
                />
                <span>Test</span>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                dir="ltr"
                value={gatewaysConfig.paymob.integrationId}
                onChange={(e) =>
                  setGatewaysConfig((prev) => ({
                    ...prev,
                    paymob: { ...prev.paymob, integrationId: e.target.value },
                  }))
                }
                placeholder="Integration ID"
                className="gb-input text-left"
              />
              <input
                type="text"
                dir="ltr"
                value={gatewaysConfig.paymob.iframeId}
                onChange={(e) =>
                  setGatewaysConfig((prev) => ({
                    ...prev,
                    paymob: { ...prev.paymob, iframeId: e.target.value },
                  }))
                }
                placeholder="iFrame ID"
                className="gb-input text-left"
              />
            </div>
            <input
              type="password"
              dir="ltr"
              value={paymobApiKey}
              onChange={(e) => setPaymobApiKey(e.target.value)}
              placeholder={secretsStatus.paymobApiKey ? 'API Key (مُهيأ ✓)' : 'API Key'}
              className="gb-input text-left"
            />
            <input
              type="password"
              dir="ltr"
              value={paymobHmac}
              onChange={(e) => setPaymobHmac(e.target.value)}
              placeholder={secretsStatus.paymobHmac ? 'HMAC Secret (مُهيأ ✓)' : 'HMAC Secret'}
              className="gb-input text-left"
            />
          </div>

          {/* Fawry */}
          <div className="space-y-2.5 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] p-4 text-xs">
            <div className="flex items-center justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 font-black text-[#12100E]">
                <input
                  type="checkbox"
                  checked={gatewaysConfig.fawry.enabled}
                  onChange={(e) =>
                    setGatewaysConfig((prev) => ({
                      ...prev,
                      fawry: { ...prev.fawry, enabled: e.target.checked },
                    }))
                  }
                  className="accent-[#0D0C0B]"
                />
                <span>Fawry Pay (فوري)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold">
                <input
                  type="checkbox"
                  checked={gatewaysConfig.fawry.testMode}
                  onChange={(e) =>
                    setGatewaysConfig((prev) => ({
                      ...prev,
                      fawry: { ...prev.fawry, testMode: e.target.checked },
                    }))
                  }
                />
                <span>Test</span>
              </label>
            </div>
            <input
              type="text"
              dir="ltr"
              value={gatewaysConfig.fawry.merchantCode}
              onChange={(e) =>
                setGatewaysConfig((prev) => ({
                  ...prev,
                  fawry: { ...prev.fawry, merchantCode: e.target.value },
                }))
              }
              placeholder="Merchant Code"
              className="gb-input text-left"
            />
            <input
              type="password"
              dir="ltr"
              value={fawrySecurityKey}
              onChange={(e) => setFawrySecurityKey(e.target.value)}
              placeholder={secretsStatus.fawrySecurityKey ? 'Security Key (مُهيأ ✓)' : 'Security Key'}
              className="gb-input text-left"
            />
          </div>
        </div>

        {gwErr && <p className="text-xs font-extrabold text-[#9E1C22]">{gwErr}</p>}
        {gwMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{gwMsg}</p>}
        <button
          type="submit"
          disabled={gwSaving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
        >
          {gwSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>{t('حفظ بوابات الدفع', 'Save Payment Gateways')}</span>
        </button>
      </form>

      {/* Google OAuth Configuration */}
      <form
        onSubmit={handleSaveGoogleOAuth}
        className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
              <ShieldCheck className="h-4.5 w-4.5 text-[#1B6B3A]" />
              <span>{t('تسجيل الدخول بجوجل', 'Google Login Settings')}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#12100E]/65">
              {t(
                'يدعم القراءة التلقائية من متغيرات Cloudflare Env أو إدخال المفاتيح هنا لكل عميل.',
                'Reads Cloudflare Environment Variables first, or falls back to keys saved here.'
              )}
            </p>
          </div>
          <span
            className={`rounded-lg px-2.5 py-1 text-[11px] font-black ${
              restaurantSettings.googleOauthConfigured
                ? 'bg-[#1B6B3A]/15 text-[#1B6B3A]'
                : 'bg-[#12100E]/8 text-[#12100E]/65'
            }`}
          >
            {restaurantSettings.googleEnvConfigured
              ? t('مفعل من Cloudflare Env ✓', 'Active via Cloudflare Env ✓')
              : restaurantSettings.googleOauthConfigured
              ? t('مفعل من الإعدادات ✓', 'Active via Settings ✓')
              : t('في انتظار المفاتيح', 'Keys Not Added Yet')}
          </span>
        </div>

        <div className="rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#12100E]/75">
              {t('رابط العودة (Authorized Redirect URI) في Google Cloud:', 'Authorized Redirect URI for Google Cloud:')}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(googleCallbackUrl);
                setCopiedRedirectUri(true);
                window.setTimeout(() => setCopiedRedirectUri(false), 2000);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#12100E]/15 bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#12100E]"
            >
              {copiedRedirectUri ? <Check className="h-3.5 w-3.5 text-[#1B6B3A]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedRedirectUri ? t('تم النسخ', 'Copied') : t('نسخ الرابط', 'Copy URI')}</span>
            </button>
          </div>
          <p dir="ltr" className="mt-1.5 break-all font-mono-num text-[11px] font-bold text-[#9C6F14]">
            {googleCallbackUrl}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('Google Client ID', 'Google Client ID')}
            </label>
            <input
              type="text"
              dir="ltr"
              value={googleClientIdInput}
              onChange={(e) => setGoogleClientIdInput(e.target.value)}
              placeholder="xxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
              className="gb-input font-mono-num text-left"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('Google Client Secret', 'Google Client Secret')}
            </label>
            <div className="relative">
              <input
                type={showGoogleSecret ? 'text' : 'password'}
                dir="ltr"
                value={googleClientSecretInput}
                onChange={(e) => setGoogleClientSecretInput(e.target.value)}
                placeholder={
                  restaurantSettings.googleSecretConfigured
                    ? t('مُهيأ ✓ (اتركه فارغاً للإبقاء على الحالي)', 'Configured ✓ (leave blank to keep)')
                    : 'GOCSPX-...'
                }
                className="gb-input pr-10 font-mono-num text-left"
              />
              <button
                type="button"
                onClick={() => setShowGoogleSecret((prev) => !prev)}
                className="absolute inset-y-0 right-2.5 flex items-center text-[#12100E]/55"
                aria-label={t('إظهار المفتاح السري', 'Toggle secret visibility')}
              >
                {showGoogleSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        {googleErr && <p className="text-xs font-extrabold text-[#9E1C22]">{googleErr}</p>}
        {googleMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{googleMsg}</p>}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={googleSaving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
          >
            {googleSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{t('حفظ مفاتيح جوجل', 'Save Google Keys')}</span>
          </button>
          {(restaurantSettings.dbGoogleClientId || googleClientIdInput) && (
            <button
              type="button"
              disabled={googleSaving}
              onClick={handleClearDbGoogleOAuth}
              className="rounded-xl border border-[#9E1C22]/25 bg-white px-4 py-2.5 text-xs font-extrabold text-[#9E1C22] hover:bg-[#9E1C22]/5 disabled:opacity-60"
            >
              {t('مسح مفاتيح القاعدة', 'Clear DB Keys')}
            </button>
          )}
        </div>
      </form>

      {/* Admin Account Credentials & Password Change */}
      <form
        onSubmit={handleChangeCredentials}
        className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <KeyRound className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('حساب الإدارة — تغيير باسورد الإدارة', 'Admin Account — Change Admin Password')}</span>
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('البريد الإلكتروني الحالي', 'Current Email')}
            </label>
            <input
              type="email"
              dir="ltr"
              readOnly
              value={currentAdminEmail}
              className="gb-input bg-[#FAF6EE] text-left opacity-80"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('البريد الإلكتروني الجديد *', 'New Email *')}
            </label>
            <input
              type="email"
              dir="ltr"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="owner@restaurant.com"
              className="gb-input text-left"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('كلمة السر الحالية *', 'Current Password *')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              value={curPass}
              onChange={(e) => setCurPass(e.target.value)}
              placeholder="••••••••"
              className="gb-input text-left"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('كلمة السر الجديدة (٨ أحرف على الأقل) *', 'New Password (Min 8 chars) *')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              minLength={8}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="••••••••"
              className="gb-input text-left"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">
              {t('تأكيد كلمة السر الجديدة *', 'Confirm New Password *')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              minLength={8}
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              placeholder="••••••••"
              className="gb-input text-left"
            />
          </div>
        </div>
        {passErr && <p className="text-xs font-extrabold text-[#9E1C22]">{passErr}</p>}
        {passMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{passMsg}</p>}
        <button
          type="submit"
          disabled={credSaving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
        >
          {credSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>{t('تغيير باسورد الإدارة', 'Change Admin Password')}</span>
        </button>
      </form>
    </div>
  );
}

/* ==================== 3. TEAM & PERMISSIONS PANEL (STAFF ONLY) ==================== */
export function AdminPermissionsPanel() {
  const {
    currentUser,
    usersList,
    branches,
    restaurantSettings,
    upsertStaffUserByEmail,
    setUserRole,
    deleteStaffUser,
    updateUserActive,
    resetStaffUserPassword,
    fetchStaffUsers,
    updateRestaurantSettings,
    saveConfigToServer,
  } = useStore();
  const { lang, t } = useLanguage();

  useEffect(() => {
    fetchStaffUsers();
  }, []);

  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('cashier');
  const [branchId, setBranchId] = useState(branches[0]?.id || 'downtown');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [resetModalUid, setResetModalUid] = useState<string | null>(null);
  const [newPassInput, setNewPassInput] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [matrix, setMatrix] = useState<RolePermissionsMatrix>(
    restaurantSettings.rolePermissions || DEFAULT_ROLE_PERMISSIONS
  );
  const [matrixSaving, setMatrixSaving] = useState(false);
  const [matrixMsg, setMatrixMsg] = useState('');

  const [posOpenUid, setPosOpenUid] = useState<string | null>(null);
  const [posDraft, setPosDraft] = useState<PosUserPermissions | null>(null);
  const [posSavingUid, setPosSavingUid] = useState<string | null>(null);
  const [posMsg, setPosMsg] = useState<{ uid: string; ok: boolean; text: string } | null>(null);

  const roleDetails: Record<string, { labelAr: string; labelEn: string; permsAr: string; permsEn: string }> = {
    owner: {
      labelAr: 'المالك',
      labelEn: 'Owner',
      permsAr: 'كل الصفحات والصلاحيات بالكامل',
      permsEn: 'All pages and full permissions',
    },
    admin: {
      labelAr: 'إدارة',
      labelEn: 'Admin',
      permsAr: 'كل الصفحات والصلاحيات بالكامل',
      permsEn: 'All pages and full permissions',
    },
    cashier: {
      labelAr: 'كاشير',
      labelEn: 'Cashier',
      permsAr: 'صالة + دليفري | اوردر جديد / فويد / خصم / هولد / اكسترا | اوردراته وتقفيلته فقط (بدون تقارير الإدارة)',
      permsEn: 'Hall + Delivery | Orders / Void / Discount / Hold / Extras | Own orders & closing only',
    },
    hall_cashier: {
      labelAr: 'كاشير صالة',
      labelEn: 'Hall Cashier',
      permsAr: 'صفحة كاشير الصالة فقط | فتح/قفل/نقل/تقسيم طاولة | فويد / خصم / هولد / اكسترا | طاولاته وتقفيلته فقط',
      permsEn: 'Hall POS only | Open/Close/Transfer/Split | Own tables & closing only',
    },
    delivery_cashier: {
      labelAr: 'كاشير دليفري',
      labelEn: 'Delivery Cashier',
      permsAr: 'صفحة كاشير الدليفري فقط | اوردراته فقط | فويد / خصم / هولد / اكسترا | نسبة المطعم وتقفيلته فقط',
      permsEn: 'Delivery POS only | Own orders only | Commission & closing only',
    },
    delivery: {
      labelAr: 'مندوب',
      labelEn: 'Delivery',
      permsAr: 'الطلبات الخاصة به فقط',
      permsEn: 'Own assigned orders only',
    },
    accountant: {
      labelAr: 'محاسب',
      labelEn: 'Accountant',
      permsAr: 'التقارير والماليات',
      permsEn: 'Reports & Finance',
    },
    sales: {
      labelAr: 'مبيعات',
      labelEn: 'Sales',
      permsAr: 'الطلبات والعملاء',
      permsEn: 'Orders & Customers',
    },
    warehouse: {
      labelAr: 'مخازن',
      labelEn: 'Warehouse',
      permsAr: 'إدارة المنيو والمخزون',
      permsEn: 'Menu & Stock management',
    },
  };

  const openPosEditor = (u: any) => {
    if (posOpenUid === u.uid) {
      setPosOpenUid(null);
      setPosDraft(null);
      return;
    }
    const base = resolvePosPermissions({
      role: u.role,
      permissions: u.permissions,
    });
    setPosOpenUid(u.uid);
    setPosDraft({
      ...base,
      paymentMethods: { ...base.paymentMethods },
    });
    setPosMsg(null);
  };

  const handleSavePosPermissions = async (u: any) => {
    if (!posDraft) return;
    setPosSavingUid(u.uid);
    setPosMsg(null);
    try {
      const nextPerms = {
        ...(u.permissions || DEFAULT_PERMISSIONS_BY_ROLE[u.role as UserRole] || DEFAULT_PERMISSIONS_BY_ROLE.cashier),
        pos: posDraft,
      };
      const res = await apiFetch(`/api/users/${encodeURIComponent(u.uid)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: u.name,
          role: u.role,
          active: (u as any).active ?? 1,
          permissions: nextPerms,
        }),
      });
      const parsed = await safeReadJson<{ ok?: boolean; success?: boolean; error?: string }>(res);
      if (!parsed.parsed) {
        setPosMsg({ uid: u.uid, ok: false, text: parsed.error || 'تعذر قراءة رد الخادم' });
      } else if (!res.ok || parsed.data.ok === false) {
        setPosMsg({ uid: u.uid, ok: false, text: parsed.data.error || 'تعذر حفظ الصلاحيات' });
      } else {
        setPosMsg({ uid: u.uid, ok: true, text: 'تم حفظ صلاحيات الكاشير والدفع بنجاح' });
        await fetchStaffUsers();
        window.setTimeout(() => setPosMsg((prev) => (prev?.uid === u.uid ? null : prev)), 3000);
      }
    } catch {
      setPosMsg({ uid: u.uid, ok: false, text: 'تعذر الاتصال بالخادم' });
    } finally {
      setPosSavingUid(null);
    }
  };

  const handleUpsert = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    const basePerms = { ...(DEFAULT_PERMISSIONS_BY_ROLE[role] || DEFAULT_PERMISSIONS_BY_ROLE.cashier) };
    const defaultPos = DEFAULT_POS_PERMISSIONS_BY_ROLE[role] || DEFAULT_POS_PERMISSIONS_BY_ROLE.cashier;
    const res = await upsertStaffUserByEmail(
      email,
      name,
      role,
      { ...basePerms, pos: defaultPos } as any,
      password,
      branchId
    );
    if (!res.ok) {
      setErrMsg(res.error || t('تعذر إنشاء المستخدم.', 'Could not create user.'));
      return;
    }
    setName('');
    setEmail('');
    setPassword('');
    setRole('cashier');
    setBranchId(branches[0]?.id || 'downtown');
    setShowAddForm(false);
    setMsg('تم إنشاء وتفعيل المستخدم بنجاح');
    window.setTimeout(() => setMsg(''), 3500);
    await fetchStaffUsers();
  };

  const handleResetPasswordSubmit = async (targetUid: string) => {
    setResetMsg('');
    const res = await resetStaffUserPassword(targetUid, newPassInput);
    if (!res.ok) {
      setResetMsg(res.error || 'تعذر تغيير كلمة المرور');
      return;
    }
    setResetMsg(res.message || 'تم تغيير كلمة المرور بنجاح');
    setTimeout(() => {
      setResetModalUid(null);
      setNewPassInput('');
      setResetMsg('');
    }, 2000);
  };

  // Filter out customer accounts — show staff and admins
  const staffOnlyUsers = usersList.filter(
    (u) => u.role !== 'customer'
  );

  const filteredStaff = staffOnlyUsers.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (u.email || '').toLowerCase().includes(q) || (u.name || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Header + Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <ShieldCheck className="h-5 w-5 text-[#9C6F14]" />
            <span>{t('الفريق والصلاحيات والمستخدمين', 'Team & Permissions & Users')}</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#12100E]/65">
            {t(
              'إدارة حسابات الإدارة والكاشير والمناديب والموظفين مع صلاحيات مخصصة وباسورد.',
              'Manage staff accounts with roles, permissions, active status and passwords.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm((prev) => !prev);
            setErrMsg('');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4A43A] px-4 py-2.5 text-xs font-black text-[#0D0C0B] hover:bg-[#E5B84B]"
        >
          {showAddForm ? <X className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          <span>{showAddForm ? t('إغلاق النموذج', 'Close Form') : t('إضافة مستخدم جديد', 'Add New User')}</span>
        </button>
      </div>

      {msg && (
        <p className="rounded-xl border border-[#1B6B3A]/25 bg-[#1B6B3A]/10 px-4 py-2.5 text-xs font-extrabold text-[#1B6B3A]">
          {msg}
        </p>
      )}

      {/* Create User Form */}
      {showAddForm && (
        <form
          onSubmit={handleUpsert}
          className="space-y-4 rounded-2xl border border-[#D4A43A]/45 bg-[#FFFDF9] p-5"
        >
          <div className="flex items-center gap-2 text-[#9C6F14]">
            <Lock className="h-4.5 w-4.5" />
            <h3 className="text-sm font-black text-[#12100E]">
              {t('إنشاء مستخدم جديد (إيميل + باسورد)', 'Create New User (Email + Password)')}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold">{t('الاسم *', 'Name *')}</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('مثال: محمد علي', 'Staff Name')}
                className="gb-input"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">{t('الإيميل *', 'Email *')}</label>
              <input
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@restaurant.com"
                className="gb-input text-left"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">{t('الباسورد *', 'Password *')}</label>
              <input
                type="password"
                dir="ltr"
                required
                minLength={4}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="gb-input text-left"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">{t('الصلاحية / الدور *', 'Role *')}</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="gb-input font-bold"
              >
                <option value="cashier">كاشير</option>
                <option value="hall_cashier">كاشير صالة</option>
                <option value="delivery_cashier">كاشير دليفري</option>
                <option value="admin">{t('إدارة', 'Admin')}</option>
                <option value="delivery">{t('مندوب', 'Delivery')}</option>
                <option value="accountant">{t('محاسب', 'Accountant')}</option>
                <option value="sales">{t('مبيعات', 'Sales')}</option>
                <option value="warehouse">{t('مخازن', 'Warehouse')}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">{t('الفرع *', 'Branch *')}</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="gb-input"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {lang === 'en' ? b.nameEn || b.name : b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live auto-assigned permissions summary */}
          <div className="rounded-xl border border-[#D4A43A]/40 bg-[#FAF6EE] p-3 text-xs">
            <p className="font-black text-[#12100E]">
              الصلاحيات المحددة تلقائياً لدور «{(roleDetails[role] || roleDetails.cashier).labelAr}»:
            </p>
            <p className="mt-1 font-bold text-[#9C6F14]">
              {(roleDetails[role] || roleDetails.cashier).permsAr}
            </p>
          </div>

          {errMsg && (
            <p className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/10 px-4 py-2.5 text-xs font-extrabold text-[#9E1C22]">
              {errMsg}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-extrabold text-[#D4A43A]"
            >
              {t('حفظ وإنشاء المستخدم', 'Save & Create User')}
            </button>
          </div>
        </form>
      )}

      {/* Staff Team List with Edit / Delete / Activate / Reset Password */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-black text-[#12100E]">
            {t('قائمة المستخدمين والموظفين', 'Users & Staff List')} ({filteredStaff.length})
          </h3>
          <div className="relative w-full sm:w-64">
            <Search
              className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#12100E]/45 ${
                lang === 'en' ? 'left-3' : 'right-3'
              }`}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('بحث بالإيميل أو الاسم...', 'Search email or name...')}
              className={`gb-input ${lang === 'en' ? 'pl-9' : 'pr-9'}`}
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredStaff.map((u) => {
            const rKey = (u.role || 'cashier');
            const details = roleDetails[rKey] || roleDetails.cashier;
            const branch = branches.find((b) => b.id === u.preferredBranchId);
            const isOwner = u.uid === 'admin1' || u.email === 'khaledalnimr2212003@gmail.com' || u.email === 'admin@elmotam.com';
            const isSelf = currentUser?.uid === u.uid;
            const isActive = (u as any).active !== 0;
            const isPosExpanded = posOpenUid === u.uid && posDraft !== null;

            return (
              <div
                key={u.uid}
                className={`space-y-3 rounded-xl border p-4 ${
                  isActive ? 'border-[#12100E]/10 bg-[#FAF6EE]' : 'border-red-200 bg-red-50/50 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-black text-[#12100E]">{u.name}</p>
                      <span className="rounded-md bg-[#0D0C0B] px-2 py-0.5 text-[10px] font-black text-[#D4A43A]">
                        {lang === 'en' ? details.labelEn : details.labelAr}
                      </span>
                      {isActive ? (
                        <span className="rounded-md bg-[#1B6B3A] px-2 py-0.5 text-[10px] font-bold text-white">
                          {t('نشط', 'Active')}
                        </span>
                      ) : (
                        <span className="rounded-md bg-[#9E1C22] px-2 py-0.5 text-[10px] font-bold text-white">
                          {t('موقوف', 'Inactive')}
                        </span>
                      )}
                      {branch && (
                        <span className="rounded-md border border-[#12100E]/12 bg-white px-2 py-0.5 text-[10px] font-bold text-[#12100E]/75">
                          {lang === 'en' ? branch.nameEn || branch.name : branch.name}
                        </span>
                      )}
                    </div>
                    <p dir="ltr" className="font-mono-num text-xs text-right text-[#12100E]/70">
                      {u.email}
                    </p>
                    <p className="text-[11px] font-semibold text-[#9C6F14]">
                      {lang === 'en' ? details.permsEn : details.permsAr}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={rKey}
                      disabled={isOwner}
                      onChange={async (e) => {
                        const nextRole = e.target.value as UserRole;
                        await setUserRole(u.uid, nextRole);
                        const nextPos = DEFAULT_POS_PERMISSIONS_BY_ROLE[nextRole];
                        if (nextPos) {
                          const nextPerms = {
                            ...(DEFAULT_PERMISSIONS_BY_ROLE[nextRole] || DEFAULT_PERMISSIONS_BY_ROLE.cashier),
                            pos: nextPos,
                          };
                          await apiFetch(`/api/users/${encodeURIComponent(u.uid)}`, {
                            method: 'PATCH',
                            body: JSON.stringify({
                              name: u.name,
                              role: nextRole,
                              active: (u as any).active ?? 1,
                              permissions: nextPerms,
                            }),
                          });
                        }
                        await fetchStaffUsers();
                      }}
                      className="gb-input !w-auto !min-h-[38px] !py-1 text-xs font-extrabold disabled:opacity-60"
                    >
                      <option value="cashier">كاشير</option>
                      <option value="hall_cashier">كاشير صالة</option>
                      <option value="delivery_cashier">كاشير دليفري</option>
                      <option value="admin">{t('إدارة', 'Admin')}</option>
                      <option value="delivery">{t('مندوب', 'Delivery')}</option>
                      <option value="accountant">{t('محاسب', 'Accountant')}</option>
                      <option value="sales">{t('مبيعات', 'Sales')}</option>
                      <option value="warehouse">{t('مخازن', 'Warehouse')}</option>
                    </select>

                    {/* Fine-grained POS Permissions toggle */}
                    {!isOwner && (
                      <button
                        type="button"
                        onClick={() => openPosEditor(u)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-extrabold ${
                          isPosExpanded
                            ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]'
                            : 'border-[#D4A43A]/50 bg-[#FFFDF9] text-[#9C6F14] hover:bg-[#D4A43A]/15'
                        }`}
                      >
                        {t('صلاحيات الكاشير والدفع', 'POS & Pay Perms')}
                      </button>
                    )}

                    {/* Activate / Deactivate button */}
                    {!isOwner && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateUserActive(u.uid, !isActive);
                          await fetchStaffUsers();
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                          isActive
                            ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-green-300 bg-green-50 text-green-800 hover:bg-green-100'
                        }`}
                      >
                        {isActive ? t('إيقاف', 'Deactivate') : t('تنشيط', 'Activate')}
                      </button>
                    )}

                    {/* Reset Password button */}
                    <button
                      type="button"
                      onClick={() => {
                        setResetModalUid(u.uid);
                        setNewPassInput('');
                        setResetMsg('');
                      }}
                      className="rounded-lg border border-[#12100E]/20 bg-white p-2 text-[#12100E] hover:bg-[#12100E] hover:text-[#D4A43A]"
                      title={t('تغيير كلمة المرور', 'Reset Password')}
                    >
                      <Lock className="h-4 w-4" />
                    </button>

                    {!isOwner && !isSelf && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (window.confirm(t('هل أنت متأكد من حذف هذا المستخدم؟', 'Are you sure you want to delete this user?'))) {
                            await deleteStaffUser(u.uid);
                            await fetchStaffUsers();
                          }
                        }}
                        className="rounded-lg border border-[#9E1C22]/25 bg-white p-2 text-[#9E1C22] hover:bg-[#9E1C22] hover:text-white"
                        title={t('حذف الحساب', 'Delete Account')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable POS & Payment Methods Permissions Editor */}
                {isPosExpanded && posDraft && (
                  <div className="space-y-3 rounded-xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-black text-[#12100E]">
                        {t('صلاحيات الكاشير الدقيقة وطرق الدفع المسموحة', 'Granular POS Permissions & Allowed Payment Methods')}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPosOpenUid(null);
                          setPosDraft(null);
                        }}
                        className="text-[11px] font-bold text-[#12100E]/60 hover:text-[#12100E]"
                      >
                        {t('إغلاق', 'Close')}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                      {(
                        [
                          ['canOpenHall', 'فتح كاشير الصالة'],
                          ['canOpenDelivery', 'فتح كاشير الدليفري'],
                          ['canVoid', 'إلغاء / فويد'],
                          ['canDiscount', 'عمل خصم'],
                          ['canSplit', 'تقسيم الفاتورة'],
                          ['canTransfer', 'تحويل الطاولة'],
                          ['canHold', 'عمل هولد'],
                          ['canViewVoidReport', 'تقرير الفويد'],
                          ['canViewSalesReports', 'تقارير المبيعات'],
                        ] as [keyof PosUserPermissions, string][]
                      ).map(([k, label]) => (
                        <label
                          key={String(k)}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#12100E]/10 bg-[#FAF6EE] px-2.5 py-2 text-[11px] font-bold"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(posDraft[k])}
                            onChange={(e) =>
                              setPosDraft((prev) => (prev ? { ...prev, [k]: e.target.checked } : prev))
                            }
                            className="h-3.5 w-3.5 accent-[#0D0C0B]"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 border-t border-[#12100E]/10 pt-3">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-extrabold text-[#12100E]/80">
                          {t('أقصى نسبة خصم %:', 'Max Discount %:')}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={posDraft.maxDiscountPercent}
                          onChange={(e) =>
                            setPosDraft((prev) =>
                              prev
                                ? { ...prev, maxDiscountPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }
                                : prev
                            )
                          }
                          className="gb-input !w-20 !min-h-[34px] !py-1 text-center font-mono-num text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-extrabold text-[#12100E]/80">
                          {t('طرق الدفع المسموحة:', 'Allowed Payments:')}
                        </span>
                        {(
                          [
                            ['cash', 'كاش'],
                            ['visa', 'فيزا'],
                            ['wallet', 'محفظة'],
                            ['credit', 'آجل'],
                          ] as [keyof PosUserPermissions['paymentMethods'], string][]
                        ).map(([pk, plabel]) => (
                          <label
                            key={String(pk)}
                            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#12100E]/12 bg-white px-2.5 py-1.5 text-[11px] font-bold"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(posDraft.paymentMethods[pk])}
                              onChange={(e) =>
                                setPosDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        paymentMethods: {
                                          ...prev.paymentMethods,
                                          [pk]: e.target.checked,
                                        },
                                      }
                                    : prev
                                )
                              }
                              className="h-3.5 w-3.5 accent-[#1B6B3A]"
                            />
                            <span>{plabel}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div>
                        {posMsg?.uid === u.uid && (
                          <p
                            className={`text-xs font-extrabold ${
                              posMsg.ok ? 'text-[#1B6B3A]' : 'text-[#9E1C22]'
                            }`}
                          >
                            {posMsg.text}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={posSavingUid === u.uid}
                        onClick={() => handleSavePosPermissions(u)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-5 py-2 text-xs font-black text-[#D4A43A] disabled:opacity-60"
                      >
                        {posSavingUid === u.uid && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>{t('حفظ الصلاحيات', 'Save Permissions')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Reset Password Modal */}
      {resetModalUid && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-[#FFFDF9] p-6 shadow-xl">
            <h3 className="text-base font-black text-[#12100E]">
              {t('إعادة تعيين كلمة المرور للمستخدم', 'Reset User Password')}
            </h3>
            <p className="text-xs text-[#12100E]/70">
              {t('أدخل كلمة المرور الجديدة (4 أحرف على الأقل):', 'Enter new password (at least 4 characters):')}
            </p>
            <input
              type="password"
              dir="ltr"
              value={newPassInput}
              onChange={(e) => setNewPassInput(e.target.value)}
              placeholder="••••••"
              className="gb-input text-left"
            />
            {resetMsg && (
              <p className={`text-xs font-bold ${resetMsg.includes('نجاح') ? 'text-[#1B6B3A]' : 'text-[#9E1C22]'}`}>
                {resetMsg}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalUid(null)}
                className="rounded-xl border border-[#12100E]/20 px-4 py-2 text-xs font-bold"
              >
                {t('إلغاء', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={() => handleResetPasswordSubmit(resetModalUid)}
                className="rounded-xl bg-[#0D0C0B] px-5 py-2 text-xs font-extrabold text-[#D4A43A]"
              >
                {t('حفظ كلمة المرور', 'Save Password')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role Permissions Matrix (#20) */}
      <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black text-[#12100E]">
              {t('مصفوفة صلاحيات الأدوار', 'Role Permissions Matrix')}
            </h3>
            <p className="text-xs text-[#12100E]/65">
              {t(
                'تحكم في الأقسام المسموحة لكل دور وظيفي على مستوى التطبيق والخادم.',
                'Control which sections each staff role can access across the app and backend.'
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={matrixSaving}
            onClick={async () => {
              setMatrixSaving(true);
              setMatrixMsg('');
              updateRestaurantSettings({ rolePermissions: matrix });
              const res = await saveConfigToServer({ rolePermissions: matrix });
              setMatrixSaving(false);
              if (res.ok) {
                setMatrixMsg(t('تم حفظ مصفوفة الصلاحيات بنجاح.', 'Role permissions matrix saved!'));
                window.setTimeout(() => setMatrixMsg(''), 2500);
              }
            }}
            className="rounded-xl bg-[#D4A43A] px-4 py-2 text-xs font-black text-[#0D0C0B] disabled:opacity-60"
          >
            {matrixSaving ? t('جاري الحفظ...', 'Saving...') : t('حفظ مصفوفة الصلاحيات', 'Save Matrix')}
          </button>
        </div>

        {matrixMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{matrixMsg}</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-right text-xs">
            <thead>
              <tr className="border-b border-[#12100E]/12 text-[#12100E]/70">
                <th className="py-2 font-black">{t('القسم / الصلاحية', 'Section')}</th>
                <th className="py-2 text-center font-black">{t('مندوب', 'Delivery')}</th>
                <th className="py-2 text-center font-black">{t('كاشير', 'Cashier')}</th>
                <th className="py-2 text-center font-black">{t('أدمن', 'Admin')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#12100E]/8">
              {(
                [
                  { key: 'menu', ar: 'المنيو والأقسام', en: 'Menu' },
                  { key: 'orders', ar: 'الطلبات', en: 'Orders' },
                  { key: 'reservations', ar: 'الحجوزات والطاولات', en: 'Reservations' },
                  { key: 'customers', ar: 'بيانات العملاء', en: 'Customers' },
                  { key: 'reports', ar: 'التقارير المالية', en: 'Reports' },
                  { key: 'settings', ar: 'الإعدادات العامة', en: 'Settings' },
                  { key: 'reviews', ar: 'التقييمات والمراجعات', en: 'Reviews' },
                  { key: 'paymentGateways', ar: 'بوابات الدفع', en: 'Payment Gateways' },
                  { key: 'deliveryZones', ar: 'مناطق التوصيل', en: 'Delivery Zones' },
                ] as { key: RoleSectionKey; ar: string; en: string }[]
              ).map((row) => (
                <tr key={row.key}>
                  <td className="py-2.5 font-extrabold text-[#12100E]">
                    {lang === 'en' ? row.en : row.ar}
                  </td>
                  {(['delivery', 'cashier', 'admin'] as const).map((rKey) => (
                    <td key={rKey} className="py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(matrix[rKey]?.[row.key])}
                        disabled={rKey === 'admin'}
                        onChange={(e) =>
                          setMatrix((prev) => ({
                            ...prev,
                            [rKey]: { ...prev[rKey], [row.key]: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 accent-[#0D0C0B] disabled:opacity-50"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ==================== 4. REVIEWS & BRANCH ANALYTICS PANEL (#12, #24) ==================== */
export function AdminReviewsAnalyticsPanel() {
  const { reviews, branches, orders, deleteCustomerReview } = useStore();
  const { lang, t } = useLanguage();

  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [reportEmail, setReportEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailMsg, setEmailMsg] = useState('');
  const [emailErr, setEmailErr] = useState('');

  const filteredReviews = reviews.filter((r) => {
    if (selectedMonth && !r.createdAt.startsWith(selectedMonth)) return false;
    if (branchFilter !== 'all' && r.branchId !== branchFilter) return false;
    return true;
  });

  const branchStats = branches.map((b) => {
    const bReviews = reviews.filter(
      (r) =>
        (!selectedMonth || r.createdAt.startsWith(selectedMonth)) &&
        (r.branchId === b.id || r.branchName === b.name)
    );
    const bOrders = orders.filter(
      (o) =>
        (!selectedMonth || o.createdAt.startsWith(selectedMonth)) &&
        o.status !== 'cancelled' &&
        o.branchId === b.id
    );
    const avgRating =
      bReviews.length > 0
        ? bReviews.reduce((s, r) => s + r.rating, 0) / bReviews.length
        : 0;
    return {
      branch: b,
      reviewCount: bReviews.length,
      avgRating,
      orderCount: bOrders.length,
      salesTotal: bOrders.reduce((s, o) => s + o.total, 0),
    };
  });

  const topRated = [...branchStats]
    .filter((s) => s.reviewCount > 0)
    .sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount)[0];

  const mostOrdered = [...branchStats].sort(
    (a, b) => b.orderCount - a.orderCount || b.salesTotal - a.salesTotal
  )[0];

  const overallAvg =
    filteredReviews.length > 0
      ? (filteredReviews.reduce((s, r) => s + r.rating, 0) / filteredReviews.length).toFixed(1)
      : '5.0';

  const handleSendReportEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailMsg('');
    setEmailErr('');
    setSendingEmail(true);
    try {
      const res = await apiFetch('/api/admin/reviews-report-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: reportEmail.trim() || undefined,
          month: selectedMonth,
          topRatedBranch: topRated
            ? `${topRated.branch.name} (${topRated.avgRating.toFixed(1)}★)`
            : null,
          mostOrderedBranch: mostOrdered
            ? `${mostOrdered.branch.name} (${mostOrdered.orderCount})`
            : null,
          totalReviews: filteredReviews.length,
          avgRating: Number(overallAvg),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setEmailErr(data.error || t('تعذر إرسال التقرير.', 'Failed to send report.'));
        return;
      }
      setEmailMsg(data.message || t('تم إرسال التقرير الشهري بنجاح.', 'Monthly report sent!'));
      window.setTimeout(() => setEmailMsg(''), 3500);
    } catch {
      setEmailErr(t('حدث خطأ في الاتصال بالخادم.', 'Network error.'));
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-bold">{t('الشهر', 'Month')}</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="gb-input font-mono-num !py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold">{t('الفرع', 'Branch')}</label>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="gb-input !py-1.5 text-xs"
            >
              <option value="all">{t('كل الفروع', 'All Branches')}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {lang === 'en' ? b.nameEn || b.name : b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form onSubmit={handleSendReportEmail} className="flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold">
              {t('إرسال التقرير الشهري إلى البريد الإلكتروني', 'Send Monthly Report Email')}
            </label>
            <input
              type="email"
              dir="ltr"
              value={reportEmail}
              onChange={(e) => setReportEmail(e.target.value)}
              placeholder="owner@restaurant.com"
              className="gb-input !py-1.5 text-left text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={sendingEmail}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-4 text-xs font-extrabold text-[#D4A43A] disabled:opacity-60"
          >
            {sendingEmail ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
            <span>{t('إرسال التقرير للإيميل', 'Email Monthly Report')}</span>
          </button>
        </form>
      </div>

      {emailMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{emailMsg}</p>}
      {emailErr && <p className="text-xs font-extrabold text-[#9E1C22]">{emailErr}</p>}

      {/* Highlights Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
            <Star className="h-4 w-4 fill-[#D4A43A] text-[#D4A43A]" />
            <span>{t('الفرع الأعلى تقييماً', 'Top Rated Branch')}</span>
          </p>
          <p className="mt-1.5 text-base font-black text-[#12100E]">
            {topRated
              ? lang === 'en'
                ? topRated.branch.nameEn || topRated.branch.name
                : topRated.branch.name
              : t('لا توجد تقييمات كافية', 'No ratings yet')}
          </p>
          {topRated && (
            <p className="mt-0.5 font-mono-num text-xs font-bold text-[#1B6B3A]">
              {topRated.avgRating.toFixed(1)} ★ ({topRated.reviewCount} {t('تقييم', 'reviews')})
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#9C6F14]">
            <TrendingUp className="h-4 w-4" />
            <span>{t('أكثر فرع طلباً', 'Most Ordered Branch')}</span>
          </p>
          <p className="mt-1.5 text-base font-black text-[#12100E]">
            {mostOrdered
              ? lang === 'en'
                ? mostOrdered.branch.nameEn || mostOrdered.branch.name
                : mostOrdered.branch.name
              : '—'}
          </p>
          {mostOrdered && (
            <p className="mt-0.5 font-mono-num text-xs font-bold text-[#12100E]/70">
              {mostOrdered.orderCount} {t('طلب', 'orders')} · {formatEgp(mostOrdered.salesTotal, lang)}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#12100E]/10 bg-[#0D0C0B] p-4 text-[#FAF6EE]">
          <p className="text-xs font-bold text-[#D4A43A]">
            {t('ملخص تقييمات الفترة', 'Period Reviews Summary')}
          </p>
          <p className="font-mono-num mt-1.5 text-2xl font-black">
            {overallAvg} ★
          </p>
          <p className="mt-0.5 text-xs opacity-80">
            {filteredReviews.length} {t('تقييم مسجل', 'recorded reviews')}
          </p>
        </div>
      </div>

      {/* Reviews List */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h3 className="text-base font-black text-[#12100E]">
          {t('سجل تقييمات العملاء والفروع', 'Customer & Branch Reviews')} ({filteredReviews.length})
        </h3>
        {filteredReviews.length === 0 ? (
          <p className="py-4 text-xs text-[#12100E]/60">
            {t('لا توجد تقييمات مطابقة للفلتر المحدد.', 'No reviews matching the selected filter.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredReviews.map((rev) => (
              <div
                key={rev.id}
                className="space-y-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-black text-[#12100E]">{rev.authorName}</p>
                    <p className="text-[11px] font-bold text-[#9C6F14]">
                      {rev.branchName || t('عام', 'General')} ·{' '}
                      <span className="font-mono-num">{rev.createdAt.slice(0, 10)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#0D0C0B] px-2 py-0.5 font-mono-num text-[11px] font-black text-[#D4A43A]">
                      {rev.rating} ★
                    </span>
                    <button
                      type="button"
                      onClick={() => void deleteCustomerReview(rev.id)}
                      className="rounded-lg border border-[#9E1C22]/25 bg-white p-1.5 text-[#9E1C22]"
                      title={t('حذف التقييم', 'Delete Review')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {rev.comment && <p className="text-[#12100E]/85 leading-relaxed">{rev.comment}</p>}
                {rev.googleLink && (
                  <a
                    href={rev.googleLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1B6B3A] hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{t('عرض الفرع على خرائط جوجل', 'View on Google Maps')}</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
