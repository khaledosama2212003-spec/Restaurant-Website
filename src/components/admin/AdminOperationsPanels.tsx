import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Clock,
  CreditCard,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { BRAND, DEFAULT_PERMISSIONS_BY_ROLE, formatEgp } from '../../data/restaurant';
import { useLanguage } from '../../i18n/LanguageContext';
import { useStore } from '../../store/useStore';
import { UserRole } from '../../types';
import { apiFetch } from '../../utils/apiAuth';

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
  } = useStore();
  const { lang, t } = useLanguage();

  const [selectedBranchId, setSelectedBranchId] = useState(branches[0]?.id || 'downtown');
  const branchTables = tables
    .filter((tb) => tb.branchId === selectedBranchId)
    .sort((a, b) => a.tableNumber - b.tableNumber);

  const [countInput, setCountInput] = useState(String(branchTables.length || 10));
  const [depositOn, setDepositOn] = useState(restaurantSettings.requireTableDeposit);
  const [depositAmt, setDepositAmt] = useState(String(restaurantSettings.tableDepositAmount || 100));
  const [savedMsg, setSavedMsg] = useState('');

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
                {t('عدد الطاولات في الفرع', 'Tables Count in Branch')}
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={countInput}
                onChange={(e) => setCountInput(e.target.value)}
                className="gb-input font-mono-num"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setBranchTablesCount(selectedBranchId, Number(countInput) || 10);
                setSavedMsg(t('تم تحديث عدد الطاولات.', 'Tables count updated.'));
                window.setTimeout(() => setSavedMsg(''), 2500);
              }}
              className="min-h-[44px] rounded-xl bg-[#0D0C0B] px-4 text-xs font-extrabold text-[#D4A43A]"
            >
              {t('تطبيق العدد', 'Apply')}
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
            )}

            <button
              type="button"
              onClick={() => {
                updateRestaurantSettings({
                  requireTableDeposit: depositOn,
                  tableDepositAmount: Math.max(0, Number(depositAmt) || 0),
                });
                setSavedMsg(t('تم حفظ إعداد العربون.', 'Deposit settings saved.'));
                window.setTimeout(() => setSavedMsg(''), 2500);
              }}
              className="rounded-xl bg-[#D4A43A] px-4 py-2 text-xs font-black text-[#0D0C0B]"
            >
              {t('حفظ إعدادات العربون', 'Save Deposit Settings')}
            </button>
          </div>

          {savedMsg && <p className="text-xs font-bold text-[#1B6B3A]">{savedMsg}</p>}
        </div>

        {/* Tables Grid Editor */}
        <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-7">
          <h3 className="text-base font-black text-[#12100E]">
            {t('خريطة الطاولات وعدد الكراسي', 'Branch Tables & Seating')} ({branchTables.length})
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {branchTables.map((tb) => {
              const isAvail = tb.status === 'available';
              return (
                <div
                  key={tb.id}
                  className={`space-y-2 rounded-xl border p-3 text-xs ${
                    isAvail
                      ? 'border-[#1B6B3A]/30 bg-[#1B6B3A]/6'
                      : 'border-[#9E1C22]/30 bg-[#9E1C22]/8'
                  }`}
                >
                  <div className="flex items-center justify-between font-black">
                    <span className="font-mono-num">
                      {t(`طاولة ${tb.tableNumber}`, `Table #${tb.tableNumber}`)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateTableDetails(tb.id, {
                          status: isAvail ? 'reserved' : 'available',
                        })
                      }
                      className={`rounded px-2 py-0.5 text-[10px] font-black text-white ${
                        isAvail ? 'bg-[#1B6B3A]' : 'bg-[#9E1C22]'
                      }`}
                    >
                      {isAvail ? t('متاحة', 'Free') : t('محجوزة', 'Busy')}
                    </button>
                  </div>
                  <select
                    value={tb.seats}
                    onChange={(e) =>
                      updateTableDetails(tb.id, { seats: Number(e.target.value) as 2 | 4 | 6 })
                    }
                    className="gb-input !min-h-[34px] !py-1 text-xs"
                  >
                    <option value={2}>2 {t('أشخاص', 'seats')}</option>
                    <option value={4}>4 {t('أشخاص', 'seats')}</option>
                    <option value={6}>6 {t('أشخاص', 'seats')}</option>
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* All Table Reservations */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <h3 className="text-base font-black text-[#12100E]">
          {t('كل حجوزات الطاولات', 'All Table Reservations')} ({reservations.length})
        </h3>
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
                <p className="text-[#12100E]/75">
                  {res.branchName} · {t(`طاولة #${res.tableNumber}`, `Table #${res.tableNumber}`)} ·{' '}
                  {res.date} {res.time} · <span className="font-mono-num">{res.customerPhone}</span>
                </p>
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
    </div>
  );
}

/* ==================== 1B. DEDICATED WHATSAPP SETTINGS PANEL ==================== */
export function AdminWhatsappSettingsPanel() {
  const { restaurantSettings, updateRestaurantSettings } = useStore();
  const { t } = useLanguage();
  const [waNumber, setWaNumber] = useState(restaurantSettings.whatsappNumber || '+201012345678');
  const [waMsg, setWaMsg] = useState('');
  const [waErr, setWaErr] = useState('');

  const cleanDigits = waNumber.replace(/[\s+()-]/g, '').replace(/[^\d]/g, '');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setWaMsg('');
    setWaErr('');
    const res = updateRestaurantSettings({ whatsappNumber: waNumber });
    if (!res.ok) {
      setWaErr(res.error || t('يرجى إدخال رقم واتساب صحيح.', 'Invalid WhatsApp number.'));
      return;
    }
    setWaMsg(
      t(
        'تم حفظ رقم الواتساب بنجاح — سيتم توجيه جميع الطلبات والحجوزات وأيقونات الواتساب إليه.',
        'WhatsApp number saved for all orders, bookings & icons!'
      )
    );
    window.setTimeout(() => setWaMsg(''), 3500);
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
          className="rounded-xl bg-[#D4A43A] px-6 py-3 text-xs font-black text-[#0D0C0B] hover:bg-[#E5B84B]"
        >
          {t('حفظ رقم الواتساب', 'Save WhatsApp Number')}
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
  } = useStore();
  const { lang, t } = useLanguage();

  // Payment methods & numbers
  const [vfNumber, setVfNumber] = useState(restaurantSettings.vodafoneCashNumber);
  const [instaNumber, setInstaNumber] = useState(restaurantSettings.instaPayNumber);
  const [payToggles, setPayToggles] = useState(restaurantSettings.paymentMethods);

  // Working Hours
  const [openTime, setOpenTime] = useState(restaurantSettings.workingHours.openTime);
  const [closeTime, setCloseTime] = useState(restaurantSettings.workingHours.closeTime);
  const [daysOff, setDaysOff] = useState<number[]>(restaurantSettings.workingHours.daysOff || []);

  // Admin Account Credentials Update
  const [currentAdminEmail, setCurrentAdminEmail] = useState(currentUser?.email || '');
  const [newAdminEmail, setNewAdminEmail] = useState('');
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
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // New Delivery Zone
  const [zName, setZName] = useState('');
  const [zNameEn, setZNameEn] = useState('');
  const [zBranch, setZBranch] = useState('all');
  const [zFee, setZFee] = useState('25');
  const [zMin, setZMin] = useState('100');
  const [zTime, setZTime] = useState('35 - 45 دقيقة');
  const [settingsMsg, setSettingsMsg] = useState('');

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateRestaurantSettings({
      vodafoneCashNumber: vfNumber.trim(),
      instaPayNumber: instaNumber.trim(),
      paymentMethods: payToggles,
      workingHours: {
        openTime,
        closeTime,
        daysOff,
        allowPreOrders: false,
      },
    });
    setSettingsMsg(
      res.ok
        ? t('تم حفظ إعدادات الدفع ومواعيد العمل بنجاح!', 'Payment & working hours settings saved!')
        : res.error || ''
    );
    window.setTimeout(() => setSettingsMsg(''), 3000);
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
      setPassMsg(res.message || 'تم تغيير بيانات الإدارة، سجل دخولك من جديد');
      if (onCredentialsUpdated) {
        onCredentialsUpdated();
      }
    } finally {
      setCredSaving(false);
    }
  };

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
          <button
            type="submit"
            className="rounded-xl bg-[#D4A43A] px-8 py-3 text-xs font-black text-[#0D0C0B] hover:bg-[#E5B84B]"
          >
            {t('حفظ الإعدادات', 'Save Settings')}
          </button>
        </div>
      </form>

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
              <label className="mb-1 block text-[11px] font-bold">{t('الحد الأدنى', 'Min Order')}</label>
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

      {/* Admin Account Credentials Change */}
      <form
        onSubmit={handleChangeCredentials}
        className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <KeyRound className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('حساب الإدارة', 'Admin Account')}</span>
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
          <span>{t('حفظ بيانات الإدارة', 'Save Admin Credentials')}</span>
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
    upsertStaffUserByEmail,
    setUserRole,
    deleteStaffUser,
  } = useStore();
  const { lang, t } = useLanguage();

  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'cashier' | 'delivery'>('cashier');
  const [branchId, setBranchId] = useState(branches[0]?.id || 'downtown');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const roleDetails: Record<'admin' | 'cashier' | 'delivery', { labelAr: string; labelEn: string; permsAr: string; permsEn: string }> = {
    admin: {
      labelAr: 'إدارة',
      labelEn: 'Admin',
      permsAr: 'كل الصفحات والصلاحيات بالكامل',
      permsEn: 'All pages and full permissions',
    },
    cashier: {
      labelAr: 'كاشير',
      labelEn: 'Cashier',
      permsAr: 'الطلبات + الورديات + ملخص اليوم فقط',
      permsEn: 'Orders + Shifts + Today Summary only',
    },
    delivery: {
      labelAr: 'مندوب',
      labelEn: 'Delivery',
      permsAr: 'الطلبات الخاصة به فقط',
      permsEn: 'Own assigned orders only',
    },
  };

  const handleUpsert = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    const res = upsertStaffUserByEmail(
      email,
      name,
      role,
      { ...DEFAULT_PERMISSIONS_BY_ROLE[role] },
      password,
      branchId
    );
    if (!res.ok) {
      setErrMsg(res.error || t('تعذر حفظ الحساب.', 'Could not save account.'));
      return;
    }
    setName('');
    setEmail('');
    setPassword('');
    setRole('cashier');
    setBranchId(branches[0]?.id || 'downtown');
    setShowAddForm(false);
    setMsg(t('تم إنشاء/تحديث حساب الموظف بنجاح!', 'Staff account saved successfully!'));
    window.setTimeout(() => setMsg(''), 3000);
  };

  // STRICTLY filter OUT all customer accounts — show ONLY admin, cashier, delivery
  const staffOnlyUsers = usersList.filter(
    (u) => u.role === 'admin' || u.role === 'cashier' || u.role === 'delivery'
  );

  const filteredStaff = staffOnlyUsers.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Header + Single "إضافة حساب" Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <ShieldCheck className="h-5 w-5 text-[#9C6F14]" />
            <span>{t('الفريق والصلاحيات', 'Team & Permissions')}</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#12100E]/65">
            {t(
              'إدارة حسابات الإدارة والكاشير والمناديب فقط (لا يظهر العملاء هنا).',
              'Manage Admin, Cashier, and Delivery staff accounts only.'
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
          <span>{showAddForm ? t('إغلاق النموذج', 'Close Form') : t('إضافة حساب', 'Add Account')}</span>
        </button>
      </div>

      {msg && (
        <p className="rounded-xl border border-[#1B6B3A]/25 bg-[#1B6B3A]/10 px-4 py-2.5 text-xs font-extrabold text-[#1B6B3A]">
          {msg}
        </p>
      )}

      {/* Create Email & Password Form */}
      {showAddForm && (
        <form
          onSubmit={handleUpsert}
          className="space-y-4 rounded-2xl border border-[#D4A43A]/45 bg-[#FFFDF9] p-5"
        >
          <div className="flex items-center gap-2 text-[#9C6F14]">
            <Lock className="h-4.5 w-4.5" />
            <h3 className="text-sm font-black text-[#12100E]">
              {t('إنشاء إيميل وباسورد لحساب جديد', 'Create Email & Password')}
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
                placeholder="staff@elmotam.com"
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
              <label className="mb-1 block text-xs font-bold">{t('الصلاحية *', 'Role *')}</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'admin' | 'cashier' | 'delivery')}
                className="gb-input"
              >
                <option value="admin">{t('إدارة', 'Admin')}</option>
                <option value="cashier">{t('كاشير', 'Cashier')}</option>
                <option value="delivery">{t('مندوب', 'Delivery')}</option>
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

          <div className="rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] px-4 py-3 text-xs">
            <span className="font-black text-[#9C6F14]">
              {t('صلاحيات الدور المختار:', 'Role Permissions:')}{' '}
            </span>
            <span className="font-bold text-[#12100E]">
              {lang === 'en' ? roleDetails[role].permsEn : roleDetails[role].permsAr}
            </span>
          </div>

          {errMsg && <p className="text-xs font-extrabold text-[#9E1C22]">{errMsg}</p>}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-extrabold text-[#D4A43A]"
            >
              {t('حفظ الحساب', 'Save Account')}
            </button>
          </div>
        </form>
      )}

      {/* Role Permissions Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(['admin', 'cashier', 'delivery'] as const).map((rKey) => (
          <div key={rKey} className="rounded-xl border border-[#12100E]/10 bg-[#FFFDF9] p-3.5 text-xs">
            <p className="font-black text-[#9C6F14]">
              {lang === 'en' ? roleDetails[rKey].labelEn : roleDetails[rKey].labelAr}
            </p>
            <p className="mt-1 font-bold text-[#12100E]/75">
              {lang === 'en' ? roleDetails[rKey].permsEn : roleDetails[rKey].permsAr}
            </p>
          </div>
        ))}
      </div>

      {/* Single Staff Team List */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-black text-[#12100E]">
            {t('حسابات الفريق (إدارة / كاشير / مندوب)', 'Team Accounts')} ({filteredStaff.length})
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
            const rKey = (u.role === 'admin' || u.role === 'cashier' || u.role === 'delivery'
              ? u.role
              : 'cashier') as 'admin' | 'cashier' | 'delivery';
            const branch = branches.find((b) => b.id === u.preferredBranchId);
            const isOwner = u.email.toLowerCase() === BRAND.adminOwnerEmail.toLowerCase();
            const isSelf = currentUser?.uid === u.uid;

            return (
              <div
                key={u.uid}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-4"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-black text-[#12100E]">{u.name}</p>
                    <span className="rounded-md bg-[#0D0C0B] px-2 py-0.5 text-[10px] font-black text-[#D4A43A]">
                      {lang === 'en' ? roleDetails[rKey].labelEn : roleDetails[rKey].labelAr}
                    </span>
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
                    {lang === 'en' ? roleDetails[rKey].permsEn : roleDetails[rKey].permsAr}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={rKey}
                    disabled={isOwner}
                    onChange={(e) => setUserRole(u.uid, e.target.value as UserRole)}
                    className="gb-input !w-auto !min-h-[38px] !py-1 text-xs font-extrabold disabled:opacity-60"
                  >
                    <option value="admin">{t('إدارة', 'Admin')}</option>
                    <option value="cashier">{t('كاشير', 'Cashier')}</option>
                    <option value="delivery">{t('مندوب', 'Delivery')}</option>
                  </select>

                  {!isOwner && !isSelf && (
                    <button
                      type="button"
                      onClick={() => deleteStaffUser(u.uid)}
                      className="rounded-lg border border-[#9E1C22]/25 bg-white p-2 text-[#9E1C22] hover:bg-[#9E1C22] hover:text-white"
                      title={t('حذف الحساب', 'Delete Account')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
