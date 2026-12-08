import React, { useState } from 'react';
import {
  CalendarClock,
  Clock,
  CreditCard,
  KeyRound,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { DEFAULT_PERMISSIONS_BY_ROLE, formatEgp } from '../../data/restaurant';
import { useLanguage } from '../../i18n/LanguageContext';
import { useStore } from '../../store/useStore';
import { PermissionKey, UserPermissions, UserRole } from '../../types';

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

export function AdminSettingsOpsPanel() {
  const {
    branches,
    deliveryZones,
    restaurantSettings,
    isUsingDefaultAdminPassword,
    changeAdminPassword,
    updateRestaurantSettings,
    addDeliveryZone,
    updateDeliveryZone,
    deleteDeliveryZone,
  } = useStore();
  const { lang, t } = useLanguage();

  // Hotlines & WhatsApp & Social
  const [hotline, setHotline] = useState(restaurantSettings.hotline);
  const [extraHotlinesText, setExtraHotlinesText] = useState(
    (restaurantSettings.extraHotlines || []).join(', ')
  );
  const [whatsappNumber, setWhatsappNumber] = useState(restaurantSettings.whatsappNumber);
  const [facebook, setFacebook] = useState(restaurantSettings.socialLinks.facebook);
  const [instagram, setInstagram] = useState(restaurantSettings.socialLinks.instagram);
  const [tiktok, setTiktok] = useState(restaurantSettings.socialLinks.tiktok);

  // Payment methods & numbers
  const [vfNumber, setVfNumber] = useState(restaurantSettings.vodafoneCashNumber);
  const [instaNumber, setInstaNumber] = useState(restaurantSettings.instaPayNumber);
  const [payToggles, setPayToggles] = useState(restaurantSettings.paymentMethods);

  // Working Hours
  const [openTime, setOpenTime] = useState(restaurantSettings.workingHours.openTime);
  const [closeTime, setCloseTime] = useState(restaurantSettings.workingHours.closeTime);
  const [daysOff, setDaysOff] = useState<number[]>(restaurantSettings.workingHours.daysOff || []);

  // Admin Password Update
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');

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
    const extras = extraHotlinesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const res = updateRestaurantSettings({
      hotline: hotline.trim(),
      extraHotlines: extras,
      whatsappNumber,
      vodafoneCashNumber: vfNumber.trim(),
      instaPayNumber: instaNumber.trim(),
      paymentMethods: payToggles,
      workingHours: {
        openTime,
        closeTime,
        daysOff,
        allowPreOrders: false,
      },
      socialLinks: {
        facebook: facebook.trim(),
        instagram: instagram.trim(),
        tiktok: tiktok.trim(),
      },
    });
    setSettingsMsg(
      res.ok
        ? t('تم حفظ كافة إعدادات المطعم والخط الساخن والدفع ومواعيد العمل!', 'All settings saved!')
        : res.error || ''
    );
    window.setTimeout(() => setSettingsMsg(''), 3000);
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg('');
    setPassErr('');
    if (newPass !== confirmPass) {
      setPassErr(t('كلمتا المرور غير متطابقتين.', 'Passwords do not match.'));
      return;
    }
    const res = changeAdminPassword(curPass, newPass);
    if (!res.ok) {
      setPassErr(res.error || t('تعذر تغيير كلمة المرور.', 'Failed to update password.'));
      return;
    }
    setCurPass('');
    setNewPass('');
    setConfirmPass('');
    setPassMsg(t('تم تغيير كلمة مرور الإدارة بنجاح!', 'Admin password updated successfully!'));
    window.setTimeout(() => setPassMsg(''), 3500);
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
        {/* Hotlines, WhatsApp & Payments */}
        <div className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <Phone className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('الخط الساخن والواتساب والدفع', 'Hotlines, WhatsApp & Payments')}</span>
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold">
                {t('رقم الخط الساخن الأساسي *', 'Primary Hotline *')}
              </label>
              <input
                type="text"
                dir="ltr"
                required
                value={hotline}
                onChange={(e) => setHotline(e.target.value)}
                placeholder="12554"
                className="gb-input font-mono-num text-left"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">
                {t('أرقام خط ساخن إضافية (افصل بفاصلة)', 'Extra Hotlines (comma separated)')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={extraHotlinesText}
                onChange={(e) => setExtraHotlinesText(e.target.value)}
                placeholder="19019, 01001234567"
                className="gb-input font-mono-num text-left"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">
              {t('رقم الواتساب للطلبات والحجوزات', 'WhatsApp Number for Orders & Bookings')}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="+201012345678"
              className="gb-input font-mono-num text-left"
            />
          </div>

          <div className="space-y-2.5 border-t border-[#12100E]/10 pt-3">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-[#12100E]">
              <CreditCard className="h-4 w-4 text-[#9C6F14]" />
              <span>{t('طرق الدفع المتاحة وأرقام التحويل', 'Payment Methods & Wallet Numbers')}</span>
            </h3>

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

          {/* Social Links */}
          <div className="space-y-2.5 border-t border-[#12100E]/10 pt-3">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-[#12100E]">
              <Share2 className="h-4 w-4 text-[#9C6F14]" />
              <span>{t('روابط التواصل الاجتماعي', 'Social Media Links')}</span>
            </h3>
            <p className="text-[11px] text-[#12100E]/60">
              {t('اترك أي حقل فارغاً لإخفاء الأيقونة من الموقع بالكامل.', 'Leave any field empty to hide its icon.')}
            </p>
            <input
              type="url"
              dir="ltr"
              value={facebook}
              onChange={(e) => setFacebook(e.target.value)}
              placeholder="Facebook URL (https://facebook.com/...)"
              className="gb-input text-left"
            />
            <input
              type="url"
              dir="ltr"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="Instagram URL (https://instagram.com/...)"
              className="gb-input text-left"
            />
            <input
              type="url"
              dir="ltr"
              value={tiktok}
              onChange={(e) => setTiktok(e.target.value)}
              placeholder="TikTok URL (https://tiktok.com/...)"
              className="gb-input text-left"
            />
          </div>
        </div>

        <div className="lg:col-span-12">
          {settingsMsg && <p className="mb-2 text-xs font-extrabold text-[#1B6B3A]">{settingsMsg}</p>}
          <button
            type="submit"
            className="rounded-xl bg-[#D4A43A] px-8 py-3 text-xs font-black text-[#0D0C0B] hover:bg-[#E5B84B]"
          >
            {t('حفظ إعدادات الخط الساخن والدفع والمواعيد والسوشيال', 'Save All Settings')}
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

      {/* Admin Password Change */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <KeyRound className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('تغيير كلمة مرور الإدارة', 'Change Admin Password')}</span>
          </h2>
          {isUsingDefaultAdminPassword && (
            <span className="text-xs font-black text-[#9E1C22]">
              {t('غير الباسورد الافتراضي الآن', 'Change the default password now')}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="password"
            dir="ltr"
            required
            value={curPass}
            onChange={(e) => setCurPass(e.target.value)}
            placeholder={t('كلمة المرور الحالية *', 'Current Password *')}
            className="gb-input text-left"
          />
          <input
            type="password"
            dir="ltr"
            required
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            placeholder={t('كلمة المرور الجديدة *', 'New Password *')}
            className="gb-input text-left"
          />
          <input
            type="password"
            dir="ltr"
            required
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            placeholder={t('تأكيد كلمة المرور الجديدة *', 'Confirm New Password *')}
            className="gb-input text-left"
          />
        </div>
        {passErr && <p className="text-xs font-extrabold text-[#9E1C22]">{passErr}</p>}
        {passMsg && <p className="text-xs font-extrabold text-[#1B6B3A]">{passMsg}</p>}
        <button
          type="submit"
          className="rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-extrabold text-[#D4A43A]"
        >
          {t('تحديث كلمة المرور', 'Update Password')}
        </button>
      </form>
    </div>
  );
}

/* ==================== 3. GRANULAR RBAC & PERMISSIONS PANEL ==================== */
export function AdminPermissionsPanel() {
  const { usersList, upsertStaffUserByEmail, setUserRole, updateUserPermissions } = useStore();
  const { lang, t } = useLanguage();

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('cashier');
  const [perms, setPerms] = useState<UserPermissions>({ ...DEFAULT_PERMISSIONS_BY_ROLE.cashier });
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');

  const permLabels: { key: PermissionKey; ar: string; en: string }[] = [
    { key: 'viewOrders', ar: 'عرض الطلبات', en: 'View Orders' },
    { key: 'editMenu', ar: 'تعديل المنيو', en: 'Edit Menu' },
    { key: 'manageBranches', ar: 'إدارة الفروع والطاولات', en: 'Manage Branches' },
    { key: 'manageLoyalty', ar: 'إدارة كارت الولاء', en: 'Manage Loyalty' },
    { key: 'sendNotifications', ar: 'إرسال الإشعارات', en: 'Send Notifications' },
    { key: 'viewReports', ar: 'عرض التقارير', en: 'View Reports' },
  ];

  const handleRoleSelectChange = (newRole: UserRole) => {
    setRole(newRole);
    setPerms({ ...DEFAULT_PERMISSIONS_BY_ROLE[newRole] });
  };

  const handleUpsert = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = upsertStaffUserByEmail(email, name, role, perms);
    if (!res.ok) {
      setMsg(res.error || t('تعذر حفظ الصلاحيات.', 'Could not save user permissions.'));
      return;
    }
    setEmail('');
    setName('');
    setMsg(t('تم إضافة/تحديث البريد الإلكتروني وصلاحياته بنجاح!', 'Email & permissions saved!'));
    window.setTimeout(() => setMsg(''), 3000);
  };

  const filteredUsers = usersList.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleUpsert}
        className="space-y-4 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5"
      >
        <div className="flex items-center gap-2 text-[#9C6F14]">
          <UserPlus className="h-5 w-5" />
          <h2 className="text-base font-black text-[#12100E]">
            {t('إضافة موظف أو حساب بالبريد الإلكتروني وتحديد صلاحياته', 'Assign Email Role & Granular Permissions')}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="email"
            dir="ltr"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@alnimr.eg"
            className="gb-input text-left"
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('الاسم (اختياري)', 'Name (Optional)')}
            className="gb-input"
          />
          <select
            value={role}
            onChange={(e) => handleRoleSelectChange(e.target.value as UserRole)}
            className="gb-input"
          >
            <option value="customer">{t('عميل (Customer)', 'Customer')}</option>
            <option value="delivery">{t('مندوب توصيل (Delivery)', 'Delivery')}</option>
            <option value="cashier">{t('كاشير (Cashier)', 'Cashier')}</option>
            <option value="admin">{t('مدير / إدارة (Admin)', 'Admin')}</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {permLabels.map((p) => (
            <label
              key={p.key}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#12100E]/12 bg-[#FAF6EE] px-3 py-2 text-xs font-bold"
            >
              <input
                type="checkbox"
                checked={perms[p.key]}
                onChange={(e) =>
                  setPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))
                }
                className="accent-[#0D0C0B]"
              />
              <span>{lang === 'en' ? p.en : p.ar}</span>
            </label>
          ))}
        </div>

        {msg && <p className="text-xs font-extrabold text-[#1B6B3A]">{msg}</p>}

        <button
          type="submit"
          className="rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-xs font-extrabold text-[#D4A43A]"
        >
          {t('حفظ الصلاحيات للبريد الإلكتروني', 'Save Email Role & Permissions')}
        </button>
      </form>

      {/* Users & Staff Permissions Table */}
      <div className="space-y-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <ShieldCheck className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('الحسابات المسجلة وصلاحياتها', 'Users & Staff Permissions')} ({filteredUsers.length})</span>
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

        <div className="space-y-3">
          {filteredUsers.map((u) => (
            <div
              key={u.uid}
              className="space-y-2.5 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-[#12100E]">{u.name}</p>
                  <p className="font-mono-num text-xs text-[#12100E]/65">{u.email}</p>
                </div>
                <select
                  value={u.role}
                  onChange={(e) => setUserRole(u.uid, e.target.value as UserRole)}
                  className="gb-input !w-auto !min-h-[38px] !py-1 text-xs font-extrabold"
                >
                  <option value="customer">{t('عميل', 'Customer')}</option>
                  <option value="delivery">{t('دليفري', 'Delivery')}</option>
                  <option value="cashier">{t('كاشير', 'Cashier')}</option>
                  <option value="admin">{t('إدارة', 'Admin')}</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-[#12100E]/8 pt-2">
                {permLabels.map((p) => (
                  <label
                    key={p.key}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#12100E]/10 bg-white px-2.5 py-1 text-[11px] font-bold"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(u.permissions?.[p.key])}
                      onChange={(e) =>
                        updateUserPermissions(u.uid, {
                          ...u.permissions,
                          [p.key]: e.target.checked,
                        })
                      }
                      className="accent-[#0D0C0B]"
                    />
                    <span>{lang === 'en' ? p.en : p.ar}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
