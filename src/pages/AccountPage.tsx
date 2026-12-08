import React, { useEffect, useState } from 'react';
import { Award, Check, Gift, LogOut, Save, Sparkles, User } from 'lucide-react';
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
    branches,
    menuItems,
    loyaltySettings,
    getLoyaltyCardForPhone,
    updateMyProfile,
    signOut,
  } = useStore();
  const { lang, t } = useLanguage();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [additionalPhone, setAdditionalPhone] = useState('');
  const [savedAddress, setSavedAddress] = useState('');
  const [preferredBranchId, setPreferredBranchId] = useState('downtown');
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name);
      setPhone(currentUser.phone);
      setAdditionalPhone(currentUser.additionalPhone);
      setSavedAddress(currentUser.savedAddress);
      setPreferredBranchId(currentUser.preferredBranchId || branches[0]?.id || 'downtown');
    }
  }, [currentUser, branches]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg py-12 text-center">
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8">
          <User className="mx-auto h-10 w-10 text-[#9C6F14]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">
            {t('حسابي وكارت الولاء', 'My Account & Loyalty Card')}
          </h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            {t(
              'سجّل دخولك لحفظ عنوان التوصيل وأرقامك ومتابعة أختام كارت الولاء الخاصة بك.',
              'Sign in to save your delivery details and track your Loyalty Card stamps.'
            )}
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 rounded-xl bg-[#0D0C0B] px-6 py-3 text-sm font-extrabold text-[#D4A43A]"
          >
            {t('تسجيل الدخول', 'Sign In')}
          </button>
        </div>
      </div>
    );
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateMyProfile({
      name,
      phone,
      additionalPhone,
      savedAddress,
      preferredBranchId,
    });
    setSavedMsg(true);
    window.setTimeout(() => setSavedMsg(false), 2200);
  };

  const roleLabels = {
    customer: t('عميل', 'Customer'),
    cashier: t('كاشير', 'Cashier'),
    admin: t('إدارة المطعم', 'Admin'),
  };

  const activePhone = phone.trim() || currentUser.phone;
  const card = getLoyaltyCardForPhone(activePhone);
  const totalNeeded = Math.max(1, loyaltySettings.orders_needed || 5);
  const stamps = Math.min(totalNeeded, card.stamps_count);
  const remaining = Math.max(0, totalNeeded - stamps);
  const rewardDesc = describeLoyaltyReward(loyaltySettings, menuItems);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-[#9C6F14]">
            {currentUser.email} · {roleLabels[currentUser.role]}
          </p>
          <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">
            {t('حسابي وكارت الولاء', 'My Account & Loyalty Card')}
          </h1>
        </div>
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
      </div>

      {/* Loyalty Card Section (Replaces old Loyalty Points completely) */}
      <section className="rounded-3xl bg-[#0D0C0B] p-6 text-[#FAF6EE]">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="space-y-3 flex-1">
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

            {!activePhone ? (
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
                    aria-label={
                      filled
                        ? t(`ختم ${idx + 1} مكتمل`, `Stamp ${idx + 1} completed`)
                        : t(`ختم ${idx + 1} متبقي`, `Stamp ${idx + 1} remaining`)
                    }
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
                title={t('هدية الاوردر الجاي', 'Reward Order')}
              >
                <Gift className="h-5 w-5" />
              </div>
            </div>

            <p className="text-[11px] text-[#FAF6EE]/60">
              {t(
                'يُضاف ختم تلقائياً على كارتك المرتبط برقم تليفونك عند تأكيد استلام كل طلب (لا تُحسب الطلبات الملغاة).',
                'A stamp is added automatically to your phone number whenever an order is marked Delivered (cancelled orders do not count).'
              )}
            </p>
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

      {/* Saved Profile Form */}
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-6"
      >
        <h2 className="text-base font-black text-[#12100E]">
          {t('البيانات المحفوظة للطلبات السريعة', 'Saved Details for Fast Checkout')}
        </h2>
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

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-5 py-3 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
          >
            <Save className="h-4 w-4" />
            <span>{t('حفظ البيانات', 'Save Details')}</span>
          </button>
          {savedMsg && (
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1B6B3A]">
              <Check className="h-4 w-4" />
              <span>{t('تم الحفظ بنجاح', 'Saved Successfully')}</span>
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
