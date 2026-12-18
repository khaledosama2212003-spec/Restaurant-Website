import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, X } from 'lucide-react';
import { BRAND, BRAND_LOGO } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate?: (page: AppPage) => void;
}

export default function AuthModal({ open, onClose, onNavigate }: AuthModalProps) {
  const { loginWithServer, registerWithServer, restaurantSettings } = useStore();
  const { lang, t } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    const callbackUri = `${window.location.origin}/api/auth/google/callback`;
    const oauthStartUrl = `/api/auth/google?redirect_uri=${encodeURIComponent(callbackUri)}`;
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
        window.location.href = oauthStartUrl;
        return;
      }
      setNotice(
        data.error ||
          t(
            'مفاتيح تسجيل الدخول بجوجل غير مضافة بعد.',
            'Google login keys have not been added yet.'
          )
      );
    } catch {
      window.location.href = oauthStartUrl;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      setError(t('يرجى إدخال بريد إلكتروني صحيح.', 'Please enter a valid email address.'));
      return;
    }
    if (password.trim().length < 4) {
      setError(t('كلمة المرور يجب ألا تقل عن 4 أحرف.', 'Password must be at least 4 characters.'));
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      setError(t('يرجى كتابة اسمك بالكامل.', 'Please enter your full name.'));
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await registerWithServer(clean, password, name.trim(), whatsappNumber.trim())
          : await loginWithServer(clean, password);
      if (!res.ok) {
        setError('error' in res ? res.error : t('تعذر تسجيل الدخول.', 'Sign in failed.'));
        return;
      }
      onClose();
      if (res.user.role === 'admin' || res.user.role === 'owner') {
        onNavigate?.('admin');
      } else if (res.user.role === 'hall_cashier') {
        onNavigate?.('hall-cashier');
      } else if (res.user.role === 'delivery_cashier') {
        onNavigate?.('delivery-cashier');
      } else if (res.user.role === 'cashier' || res.user.role === 'delivery') {
        onNavigate?.('cashier');
      } else {
        onNavigate?.('menu');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/80 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#D4A43A]/35 bg-[#FFFDF9] text-[#12100E] shadow-2xl">
        <div className="flex items-center justify-between bg-[#0D0C0B] px-5 py-4 text-[#FAF6EE]">
          <div className="flex items-center gap-3">
            <img
              src={restaurantSettings.logoUrl || BRAND_LOGO}
              alt={
                lang === 'en'
                  ? restaurantSettings.heroTitleEn || BRAND.englishName
                  : restaurantSettings.heroTitleAr || BRAND.name
              }
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full border border-[#D4A43A]/50 object-cover"
            />
            <h2 className="text-lg font-extrabold text-[#D4A43A]">
              {mode === 'register' ? t('إنشاء حساب جديد', 'Create Account') : t('تسجيل الدخول', 'Sign In')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#FAF6EE]/70 transition hover:bg-white/10 hover:text-white"
            aria-label={t('إغلاق', 'Close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <button
            type="button"
            onClick={handleGoogle}
            className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-[#12100E]/15 bg-white text-xs font-extrabold text-[#12100E] transition hover:bg-[#FAF6EE]"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
            <span>{t('التسجيل بجوجل', 'Continue with Google')}</span>
          </button>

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
                  className="gb-input"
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
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
              {t('البريد الإلكتروني', 'Email Address')} <span className="text-[#9E1C22]">*</span>
            </label>
            <input
              type="email"
              dir="ltr"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@domain.com"
              className="gb-input text-left"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
              {t('كلمة المرور', 'Password')} <span className="text-[#9E1C22]">*</span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="gb-input pr-10 text-left"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-2.5 flex items-center text-[#12100E]/55"
                aria-label={t('إظهار كلمة السر', 'Toggle password visibility')}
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
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D0C0B] py-3 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{mode === 'register' ? t('إنشاء حساب', 'Create Account') : t('دخول', 'Login')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setError('');
              setNotice('');
              setMode((prev) => (prev === 'login' ? 'register' : 'login'));
            }}
            className="w-full text-center text-xs font-bold text-[#12100E]/70 hover:text-[#9C6F14]"
          >
            {mode === 'login'
              ? t('ماعندكش حساب؟ إنشاء حساب جديد', "Don't have an account? Create one")
              : t('عندك حساب بالفعل؟ تسجيل دخول', 'Already have an account? Sign in')}
          </button>
        </form>
      </div>
    </div>
  );
}
