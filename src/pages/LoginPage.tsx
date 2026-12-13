import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { BRAND, BRAND_LOGO } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { AppPage, UserAccount } from '../types';

interface LoginPageProps {
  onSuccess: (user: UserAccount) => void;
  onGuestContinue: () => void;
  onNavigate?: (page: AppPage) => void;
  initialNotice?: string;
}

function GoogleGIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage({
  onSuccess,
  onGuestContinue,
  initialNotice = '',
}: LoginPageProps) {
  const {
    restaurantSettings,
    loginWithServer,
    registerWithServer,
    enterAsGuest,
  } = useStore();
  const { lang, t } = useLanguage();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(initialNotice);

  useEffect(() => {
    if (initialNotice) setNotice(initialNotice);
  }, [initialNotice]);

  const logoSrc = restaurantSettings.logoUrl || BRAND_LOGO;
  const restaurantName =
    lang === 'en'
      ? restaurantSettings.heroTitleEn || BRAND.englishName
      : restaurantSettings.heroTitleAr || BRAND.name;
  const welcomeMessage =
    restaurantSettings.welcomeMessageAr?.trim() ||
    t('أهلا بيك في مطعم النمر', `Welcome to ${restaurantName}`);

  const handleGoogleLogin = async () => {
    setError('');
    setNotice('');
    setGoogleLoading(true);
    try {
      const res = await fetch('/api/auth/google?check=1', {
        headers: { Accept: 'application/json' },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        configured?: boolean;
        url?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.configured) {
        window.location.href = data.url || '/api/auth/google';
        return;
      }
      setNotice(
        data.error ||
          t(
            'التسجيل بجوجل هيشتغل بعد إضافة مفاتيح جوجل من الإعدادات',
            'Google Sign-In activates once Google OAuth keys are configured.'
          )
      );
    } catch {
      setNotice(
        t(
          'التسجيل بجوجل هيشتغل بعد إضافة مفاتيح جوجل من الإعدادات',
          'Google Sign-In activates once Google OAuth keys are configured.'
        )
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError(t('يرجى إدخال بريد إلكتروني صحيح.', 'Please enter a valid email address.'));
      return;
    }
    if (password.trim().length < 4) {
      setError(t('كلمة السر يجب ألا تقل عن 4 أحرف.', 'Password must be at least 4 characters.'));
      return;
    }

    if (mode === 'register' && name.trim().length < 2) {
      setError(t('يرجى كتابة اسمك بالكامل (حرفين على الأقل).', 'Please enter your full name.'));
      return;
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await registerWithServer(cleanEmail, password, name.trim(), whatsappNumber.trim())
          : await loginWithServer(cleanEmail, password);

      if (!res.ok) {
        setError('error' in res ? res.error : t('تعذر تسجيل الدخول.', 'Sign in failed.'));
        return;
      }
      onSuccess(res.user);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = async () => {
    setError('');
    setNotice('');
    setGuestLoading(true);
    try {
      await enterAsGuest();
      onGuestContinue();
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div
      dir={lang === 'en' ? 'ltr' : 'rtl'}
      className="flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-x-hidden bg-[#FAF6EE] px-3 py-6 text-[#12100E]"
    >
      <div className="mx-auto w-full max-w-[420px] rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] px-4 py-7 shadow-[0_18px_45px_rgba(13,12,11,0.08)] sm:px-7">
        {/* Centered Logo + Restaurant Name */}
        <div className="flex flex-col items-center text-center">
          <img
            src={logoSrc}
            alt={restaurantName}
            referrerPolicy="no-referrer"
            className="h-20 w-20 rounded-full border-2 border-[#D4A43A]/60 bg-white object-cover shadow-md"
          />
          <p className="font-display mt-3 text-xl font-black text-[#12100E]">{restaurantName}</p>
        </div>

        {/* Dynamic Welcome Title + Subtitle */}
        <div className="mt-4 space-y-1.5 text-center">
          <h1 className="text-2xl font-black leading-snug text-[#12100E]">{welcomeMessage}</h1>
          <p className="text-xs font-semibold leading-relaxed text-[#12100E]/65">
            {t(
              'سجل دخولك عشان تطلب أسرع وتتابع طلباتك',
              'Sign in to order faster and track your orders live'
            )}
          </p>
        </div>

        {/* Google Login Button */}
        <div className="mx-auto mt-6 w-[92%] sm:w-full">
          <button
            type="button"
            disabled={googleLoading}
            onClick={handleGoogleLogin}
            className="flex h-[52px] w-full items-center justify-center gap-3 rounded-xl border border-[#12100E]/15 bg-white px-4 text-sm font-extrabold text-[#12100E] shadow-sm transition hover:border-[#12100E]/30 hover:bg-[#FAF6EE]/60 disabled:opacity-60"
          >
            {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleGIcon />}
            <span>{t('التسجيل بجوجل', 'Continue with Google')}</span>
          </button>
        </div>

        {/* Divider */}
        <div className="mx-auto my-5 flex w-[92%] items-center gap-3 sm:w-full">
          <div className="h-px flex-1 bg-[#12100E]/12" />
          <span className="text-xs font-bold text-[#12100E]/50">{t('أو', 'OR')}</span>
          <div className="h-px flex-1 bg-[#12100E]/12" />
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleSubmit} className="mx-auto w-[92%] space-y-3.5 sm:w-full">
          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
                  {t('اكتب اسمك', 'Your Full Name')} <span className="text-[#9E1C22]">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('اكتب اسمك بالكامل...', 'Enter your full name...')}
                  className="gb-input w-full"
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
                  className="gb-input w-full text-left font-mono-num"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
              {t('البريد الإلكتروني', 'Email Address')}
            </label>
            <input
              type="email"
              dir="ltr"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@domain.com"
              className="gb-input w-full text-left"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#12100E]/80">
                {t('كلمة السر', 'Password')}
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() =>
                    setNotice(
                      t(
                        `لإعادة تعيين كلمة السر تواصل مع خدمة العملاء (${restaurantSettings.hotline || BRAND.hotline}) أو أنشئ حساباً جديداً.`,
                        `To reset your password, contact support (${restaurantSettings.hotline || BRAND.hotline}) or create a new account.`
                      )
                    )
                  }
                  className="text-[11px] font-bold text-[#9C6F14] hover:underline"
                >
                  {t('نسيت كلمة السر؟', 'Forgot password?')}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="gb-input w-full pr-10 text-left"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-2.5 flex items-center text-[#12100E]/55 hover:text-[#12100E]"
                aria-label={
                  showPassword
                    ? t('إخفاء كلمة السر', 'Hide password')
                    : t('إظهار كلمة السر', 'Show password')
                }
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 px-3 py-2 text-xs font-bold text-[#9E1C22]">
              {error}
            </p>
          )}

          {notice && (
            <p className="rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/15 px-3 py-2 text-xs font-bold text-[#12100E]">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] px-4 text-sm font-extrabold text-white transition hover:bg-[#1E1A16] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {mode === 'register'
                ? t('إنشاء حساب جديد', 'Create Account')
                : t('تسجيل دخول', 'Sign In')}
            </span>
          </button>
        </form>

        {/* Toggle Login / Create Account + Guest Mode */}
        <div className="mx-auto mt-5 flex w-[92%] flex-col items-center gap-3 text-center sm:w-full">
          <button
            type="button"
            onClick={() => {
              setError('');
              setNotice('');
              setMode((prev) => (prev === 'login' ? 'register' : 'login'));
            }}
            className="text-xs font-extrabold text-[#12100E]/80 transition hover:text-[#9C6F14]"
          >
            {mode === 'login'
              ? t('ماعندكش حساب؟ إنشاء حساب جديد', "Don't have an account? Create one")
              : t('عندك حساب بالفعل؟ تسجيل دخول', 'Already have an account? Sign in')}
          </button>

          <button
            type="button"
            disabled={guestLoading}
            onClick={handleGuest}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-[#12100E]/65 transition hover:bg-[#12100E]/5 hover:text-[#12100E]"
          >
            {guestLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{t('ادخل كضيف', 'Continue as Guest')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
