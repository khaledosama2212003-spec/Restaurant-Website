import React, { useEffect, useState } from 'react';
import {
  Award,
  CalendarClock,
  Check,
  Edit3,
  Gift,
  LogIn,
  LogOut,
  MapPin,
  Save,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import DeliveryMap from '../components/DeliveryMap';
import OrderStatusTracker from '../components/OrderStatusTracker';
import { useLanguage } from '../i18n/LanguageContext';
import { describeLoyaltyReward } from '../services/paymentController';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';

interface AccountPageProps {
  onNavigate: (page: AppPage) => void;
  onOpenAuth: () => void;
}

export default function AccountPage({ onNavigate, onOpenAuth }: AccountPageProps) {
  const {
    currentUser,
    savedCustomerProfile,
    saveCustomerPref,
    setSaveCustomerPref,
    saveCustomerProfileData,
    clearSavedCustomerProfile,
    branches,
    menuItems,
    myOrders,
    myReservations,
    loyaltySettings,
    getLoyaltyCardForPhone,
    updateMyProfile,
    signOut,
  } = useStore();
  const { lang, t } = useLanguage();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [additionalPhone, setAdditionalPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [landline, setLandline] = useState('');
  const [savedAddress, setSavedAddress] = useState('');
  const [preferredBranchId, setPreferredBranchId] = useState(branches[0]?.id || 'downtown');
  const [lat, setLat] = useState<number | undefined>(undefined);
  const [lng, setLng] = useState<number | undefined>(undefined);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [clearedMsg, setClearedMsg] = useState(false);

  useEffect(() => {
    const srcName = savedCustomerProfile?.name || currentUser?.name || '';
    const srcPhone = savedCustomerProfile?.phone || currentUser?.phone || '';
    const srcAdditional = savedCustomerProfile?.additionalPhone || currentUser?.additionalPhone || '';
    const srcWa = savedCustomerProfile?.whatsappNumber || currentUser?.whatsappNumber || '';
    const srcLandline = savedCustomerProfile?.landline || currentUser?.landline || '';
    const srcAddress = savedCustomerProfile?.writtenAddress || currentUser?.savedAddress || '';
    const srcBranch =
      savedCustomerProfile?.preferredBranchId ||
      currentUser?.preferredBranchId ||
      branches[0]?.id ||
      'downtown';
    setName(srcName);
    setPhone(srcPhone);
    setAdditionalPhone(srcAdditional);
    setWhatsappNumber(srcWa);
    setLandline(srcLandline);
    setSavedAddress(srcAddress);
    setPreferredBranchId(srcBranch);
    setLat(savedCustomerProfile?.lat);
    setLng(savedCustomerProfile?.lng);
  }, [currentUser, savedCustomerProfile, branches]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser) {
      updateMyProfile({
        name,
        phone,
        additionalPhone,
        whatsappNumber: whatsappNumber.trim() || undefined,
        landline: landline.trim() || undefined,
        savedAddress,
        preferredBranchId,
        lat,
        lng,
      });
    } else {
      saveCustomerProfileData({
        name: name.trim(),
        phone: phone.trim(),
        additionalPhone: additionalPhone.trim() || undefined,
        whatsappNumber: whatsappNumber.trim() || undefined,
        landline: landline.trim() || undefined,
        writtenAddress: savedAddress.trim(),
        lat,
        lng,
        preferredBranchId,
      });
    }
    setSavedMsg(true);
    setIsEditingProfile(false);
    window.setTimeout(() => setSavedMsg(false), 2400);
  };

  const handleClearMyData = () => {
    clearSavedCustomerProfile();
    setName('');
    setPhone('');
    setAdditionalPhone('');
    setWhatsappNumber('');
    setLandline('');
    setSavedAddress('');
    setLat(undefined);
    setLng(undefined);
    setIsEditingProfile(false);
    setClearedMsg(true);
    window.setTimeout(() => setClearedMsg(false), 2600);
  };

  const activePhone = phone.trim() || savedCustomerProfile?.phone || currentUser?.phone || '';
  const card = getLoyaltyCardForPhone(activePhone);
  const hasLoyaltyTarget =
    Boolean(loyaltySettings.is_active) &&
    typeof loyaltySettings.orders_needed === 'number' &&
    loyaltySettings.orders_needed > 0;
  const totalNeeded = hasLoyaltyTarget ? Math.max(1, loyaltySettings.orders_needed || 5) : 0;
  const stamps = hasLoyaltyTarget ? Math.min(totalNeeded, card.stamps_count) : 0;
  const remaining = hasLoyaltyTarget ? Math.max(0, totalNeeded - stamps) : 0;
  const rewardDesc = describeLoyaltyReward(loyaltySettings, menuItems);

  const latestActiveOrder =
    myOrders.find((o) => o.status !== 'delivered' && o.status !== 'cancelled') || myOrders[0];

  const welcomeName = savedCustomerProfile?.name || currentUser?.name;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-[#9C6F14]">
            {currentUser
              ? t(`مسجل دخول بـ: ${currentUser.email}`, `Signed in as: ${currentUser.email}`)
              : t('ملف العميل المحلي — بدون تسجيل إجباري', 'Customer Profile — Works Without Login')}
          </p>
          <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">
            {t('حسابي وكارت الولاء', 'My Account & Loyalty Card')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentUser ? (
            <button
              type="button"
              onClick={() => {
                signOut();
                onNavigate('home');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FFFDF9] px-4 py-2 text-xs font-extrabold text-[#12100E] hover:border-[#9E1C22] hover:text-[#9E1C22]"
            >
              <LogOut className="h-4 w-4" />
              <span>{t('تسجيل الخروج', 'Sign Out')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-4 py-2.5 text-xs font-extrabold text-[#D4A43A]"
            >
              <LogIn className="h-4 w-4" />
              <span>{t('ربط بجوجل / تسجيل الدخول', 'Login with Google / Email')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Welcome Back Banner when saved */}
      {welcomeName && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1B6B3A]/30 bg-[#1B6B3A]/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-[#1B6B3A]">
            <UserCheck className="h-4.5 w-4.5 shrink-0" />
            <span>
              {t(
                `أهلا بيك تاني يا ${welcomeName}، بياناتك محفوظة`,
                `Welcome back ${welcomeName}, your details are saved`
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsEditingProfile((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-3.5 py-1.5 text-xs font-extrabold text-[#D4A43A]"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>{t('تعديل بياناتي', 'Edit My Details')}</span>
          </button>
        </div>
      )}

      {/* Loyalty Card Section */}
      <section className="rounded-3xl bg-[#0D0C0B] p-6 text-[#FAF6EE]">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="flex-1 space-y-3">
            <div className="flex items-center gap-2 text-[#D4A43A]">
              <Award className="h-5 w-5" />
              <span className="text-xs font-extrabold">
                {t('كارت الولاء — Loyalty Card', 'Loyalty Card')}
              </span>
              {!loyaltySettings.is_active && (
                <span className="rounded-md bg-[#FAF6EE]/10 px-2 py-0.5 text-[10px] font-bold text-[#FAF6EE]/70">
                  {t('متوقف حالياً من الإدارة', 'Currently paused')}
                </span>
              )}
            </div>

            {!hasLoyaltyTarget ? (
              <p className="text-xs leading-relaxed text-[#FAF6EE]/75">
                {t(
                  'برنامج كارت الولاء غير مفعل حالياً من الإدارة.',
                  'Loyalty Card target is not currently configured by admin.'
                )}
              </p>
            ) : !activePhone ? (
              <p className="text-xs leading-relaxed text-[#FAF6EE]/75">
                {t(
                  'أدخل رقم موبايلك الأساسي في البيانات بالأسفل واحفظه ليتم ربط أختام كارت الولاء به تلقائياً.',
                  'Save your mobile number below to link your Loyalty Card stamps automatically.'
                )}
              </p>
            ) : card.is_reward_unlocked ? (
              <div className="rounded-2xl border border-[#D4A43A] bg-[#D4A43A]/15 p-4">
                <div className="flex items-center gap-2 text-[#D4A43A]">
                  <Sparkles className="h-5 w-5 shrink-0" />
                  <p className="text-sm font-black">
                    {t(
                      'مبروك! خلصت كارت الولاء، الاوردر الجاي عليه هدية',
                      'Congrats! You completed your Loyalty Card — your next order has a free reward!'
                    )}
                  </p>
                </div>
                <p className="mt-1.5 text-xs font-bold text-[#FAF6EE]/90">
                  {t('الهدية المتاحة تلقائياً:', 'Automatic Reward:')}{' '}
                  <span className="text-[#D4A43A]">
                    {lang === 'en' ? rewardDesc.labelEn : rewardDesc.labelAr}
                  </span>
                </p>
              </div>
            ) : (
              <div>
                <p className="text-lg font-black text-[#FAF6EE]">
                  {t(
                    `ليك ${stamps} من ${totalNeeded}، فاضلك ${remaining} وتاخد هديتك`,
                    `You have ${stamps} of ${totalNeeded} stamps, ${remaining} more for your reward`
                  )}
                </p>
                <p className="mt-1 text-xs text-[#FAF6EE]/70">
                  {t(
                    `هدية الطلب رقم ${totalNeeded + 1}: ${rewardDesc.labelAr}`,
                    `Order #${totalNeeded + 1} reward: ${rewardDesc.labelEn}`
                  )}
                </p>
              </div>
            )}

            {/* Stamp Circles */}
            {hasLoyaltyTarget && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
              {Array.from({ length: totalNeeded }).map((_, idx) => {
                const filled = idx < stamps || card.is_reward_unlocked;
                return (
                  <div
                    key={idx}
                    className={`flex h-12 w-12 items-center justify-center rounded-full border-2 transition-all ${
                      filled
                        ? 'border-[#D4A43A] bg-[#D4A43A] text-[#0D0C0B] shadow-lg'
                        : 'border-dashed border-[#FAF6EE]/30 bg-[#171513] text-[#FAF6EE]/35'
                    }`}
                  >
                    {filled ? (
                      <Check className="h-5 w-5 stroke-[3]" />
                    ) : (
                      <span className="font-mono-num text-xs font-bold">{idx + 1}</span>
                    )}
                  </div>
                );
              })}

              <div
                className={`flex h-12 w-12 items-center justify-center rounded-full border-2 ${
                  card.is_reward_unlocked
                    ? 'animate-gold-pulse border-[#D4A43A] bg-[#FAF6EE] text-[#0D0C0B]'
                    : 'border-[#D4A43A]/45 bg-[#171513] text-[#D4A43A]'
                }`}
              >
                <Gift className="h-5 w-5" />
              </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="shrink-0 rounded-xl bg-[#D4A43A] px-5 py-3 text-xs font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B]"
          >
            {card.is_reward_unlocked
              ? t('اطلب الآن واحصل على هديتك', 'Order Now & Claim Reward')
              : t('اطلب الآن لجمع الأختام', 'Order Now & Collect Stamps')}
          </button>
        </div>
      </section>

      {/* Latest Order Live Status Tracker */}
      {latestActiveOrder && (
        <section className="space-y-3 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-[#12100E]">
              {t(`تتبع آخر طلب (${latestActiveOrder.code})`, `Latest Order (${latestActiveOrder.code})`)}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-extrabold text-[#9C6F14] hover:underline"
            >
              {t('عرض كل الطلبات', 'View All Orders')}
            </button>
          </div>
          <OrderStatusTracker order={latestActiveOrder} />
        </section>
      )}

      {/* Saved Profile Card & Edit Form + Map + Delete Data */}
      <section className="space-y-4 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-[#12100E]">
              {t('البيانات المحفوظة للطلبات السريعة', 'Saved Details for Fast Checkout')}
            </h2>
            <p className="mt-0.5 text-xs text-[#12100E]/60">
              {t(
                'تُحفظ تلقائياً من أول طلب على جهازك، وتُدمج مع حساب جوجل عند تسجيل الدخول.',
                'Saved automatically from your first order and merged if you sign in with Google.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsEditingProfile((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] px-4 py-2 text-xs font-extrabold text-[#D4A43A]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{t('تعديل بياناتي', 'Edit My Details')}</span>
            </button>

            <button
              type="button"
              onClick={handleClearMyData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#9E1C22]/30 bg-[#9E1C22]/10 px-4 py-2 text-xs font-extrabold text-[#9E1C22] hover:bg-[#9E1C22]/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t('مسح بياناتي', 'Delete My Data')}</span>
            </button>
          </div>
        </div>

        {/* Save Preference Toggle */}
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#D4A43A]/35 bg-[#FAF6EE] px-4 py-3 text-xs">
          <span className="font-extrabold text-[#12100E]">
            {t('احفظ بياناتي للمرة الجاية', 'Save my details for next time')}
          </span>
          <input
            type="checkbox"
            checked={saveCustomerPref}
            onChange={(e) => setSaveCustomerPref(e.target.checked)}
            className="h-4 w-4 accent-[#0D0C0B]"
          />
        </label>

        {clearedMsg && (
          <p className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/10 px-4 py-2.5 text-xs font-extrabold text-[#9E1C22]">
            {t('تم مسح جميع بياناتك المحفوظة بنجاح.', 'All saved customer details cleared.')}
          </p>
        )}

        {savedMsg && (
          <p className="inline-flex items-center gap-1.5 rounded-xl border border-[#1B6B3A]/30 bg-[#1B6B3A]/10 px-4 py-2.5 text-xs font-extrabold text-[#1B6B3A]">
            <Check className="h-4 w-4" />
            <span>{t('تم حفظ وتحديث بياناتك في كل الموقع بنجاح', 'Details updated everywhere!')}</span>
          </p>
        )}

        {/* Quick Summary when not editing */}
        {!isEditingProfile && (name || phone || savedAddress) ? (
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-[#12100E]/55">{t('الاسم:', 'Name:')}</span>{' '}
              <strong className="text-[#12100E]">{name || '—'}</strong>
            </div>
            <div>
              <span className="text-[#12100E]/55">{t('الموبايل:', 'Phone:')}</span>{' '}
              <strong dir="ltr" className="font-mono-num text-[#12100E]">
                {phone || '—'}
              </strong>
            </div>
            {landline && (
              <div>
                <span className="text-[#12100E]/55">{t('الأرضي:', 'Landline:')}</span>{' '}
                <strong dir="ltr" className="font-mono-num text-[#12100E]">
                  {landline}
                </strong>
              </div>
            )}
            <div className="sm:col-span-2">
              <span className="text-[#12100E]/55">{t('العنوان:', 'Address:')}</span>{' '}
              <strong className="text-[#12100E]">{savedAddress || '—'}</strong>
            </div>
            {typeof lat === 'number' && typeof lng === 'number' && (
              <div className="sm:col-span-2 flex items-center gap-1.5 font-bold text-[#1B6B3A]">
                <MapPin className="h-3.5 w-3.5" />
                <span>
                  {t('تم حفظ موقعك على الخريطة', 'Map pin saved')} ({lat.toFixed(4)}, {lng.toFixed(4)})
                </span>
              </div>
            )}
          </div>
        ) : null}

        {/* Full Edit Form (visible when toggled or no profile yet) */}
        {(isEditingProfile || (!name && !phone)) && (
          <form onSubmit={handleSave} className="space-y-4 border-t border-[#12100E]/10 pt-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('الاسم', 'Full Name')}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="gb-input"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم الموبايل الأساسي (مربوط بكارت الولاء)', 'Primary Mobile (Linked to Loyalty Card)')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="gb-input text-left font-mono-num"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم موبايل إضافي (اختياري)', 'Secondary Mobile (Optional)')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={additionalPhone}
                  onChange={(e) => setAdditionalPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم الواتساب (اختياري)', 'WhatsApp Number (Optional)')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('رقم أرضي (اختياري)', 'Landline Number (Optional)')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={landline}
                  onChange={(e) => setLandline(e.target.value)}
                  placeholder="02XXXXXXXX"
                  className="gb-input text-left font-mono-num"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('الفرع المفضل', 'Preferred Branch')}
                </label>
                <select
                  value={preferredBranchId}
                  onChange={(e) => setPreferredBranchId(e.target.value)}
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

            <div>
              <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                {t('العنوان التفصيلي المحفوظ', 'Saved Delivery Address')}
              </label>
              <textarea
                rows={2}
                value={savedAddress}
                onChange={(e) => setSavedAddress(e.target.value)}
                placeholder={t(
                  'الشارع، رقم العمارة، الدور، الشقة، علامة مميزة...',
                  'Street, building number, floor, apartment, landmark...'
                )}
                className="gb-input resize-none"
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-bold text-[#12100E]/80">
                {t('تعديل موقعك على الخريطة', 'Update Saved Map Location')}
              </p>
              <DeliveryMap
                lat={lat}
                lng={lng}
                onChangeLocation={(la, ln) => {
                  setLat(la);
                  setLng(ln);
                }}
                onClearLocation={() => {
                  setLat(undefined);
                  setLng(undefined);
                }}
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-5 py-3 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
            >
              <Save className="h-4 w-4" />
              <span>{t('حفظ البيانات', 'Save Details')}</span>
            </button>
          </form>
        )}
      </section>

      {/* My Table Reservations */}
      <section className="space-y-3 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-black text-[#12100E]">
            <CalendarClock className="h-4.5 w-4.5 text-[#9C6F14]" />
            <span>{t('حجوزات الطاولات الخاصة بي', 'My Table Reservations')}</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('reservations')}
            className="rounded-lg bg-[#0D0C0B] px-3 py-1.5 text-xs font-extrabold text-[#D4A43A]"
          >
            {t('احجز طاولة جديدة', 'Book a Table')}
          </button>
        </div>

        {myReservations.length === 0 ? (
          <p className="text-xs text-[#12100E]/60">
            {t('لا توجد حجوزات طاولات حالية.', 'No table reservations yet.')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {myReservations.map((res) => (
              <div
                key={res.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#12100E]/10 bg-[#FAF6EE] p-3.5 text-xs"
              >
                <div>
                  <p className="font-black text-[#12100E]">
                    {res.status === 'confirmed'
                      ? t(
                          `حجزك اتأكد - طاولة رقم ${res.tableNumber}`,
                          `Confirmed — Table #${res.tableNumber}`
                        )
                      : res.status === 'awaiting_deposit'
                      ? t(
                          `بانتظار تأكيد العربون - طاولة رقم ${res.tableNumber}`,
                          `Awaiting Deposit — Table #${res.tableNumber}`
                        )
                      : t(`حجز ملغي - طاولة رقم ${res.tableNumber}`, `Cancelled — Table #${res.tableNumber}`)}
                  </p>
                  <p className="mt-0.5 text-[#12100E]/65">
                    {res.branchName} · <span className="font-mono-num">{res.date} {res.time}</span> ·{' '}
                    {res.partySize} {t('أفراد', 'guests')}
                  </p>
                </div>
                <span
                  className={`font-mono-num rounded-lg px-2.5 py-1 text-[11px] font-black ${
                    res.status === 'confirmed'
                      ? 'bg-[#1B6B3A] text-white'
                      : res.status === 'awaiting_deposit'
                      ? 'bg-[#D4A43A] text-[#0D0C0B]'
                      : 'bg-[#9E1C22]/15 text-[#9E1C22]'
                  }`}
                >
                  {res.code}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
