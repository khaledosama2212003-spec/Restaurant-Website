import React, { useState } from 'react';
import { X } from 'lucide-react';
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
  const { signInWithCredentials, restaurantSettings } = useStore();
  const { lang, t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      setError(t('يرجى إدخال بريد إلكتروني صحيح.', 'Please enter a valid email address.'));
      return;
    }
    if (!password.trim()) {
      setError(t('يرجى إدخال كلمة المرور.', 'Please enter your password.'));
      return;
    }
    setError('');
    const res = signInWithCredentials(clean, password);
    if (!res.ok) {
      setError('error' in res ? res.error : t('تعذر تسجيل الدخول.', 'Sign in failed.'));
      return;
    }
    onClose();
    if (res.user.role === 'admin') {
      onNavigate?.('admin');
    } else if (res.user.role === 'cashier' || res.user.role === 'delivery') {
      onNavigate?.('cashier');
    } else {
      onNavigate?.('account');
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
              {t('تسجيل الدخول', 'Sign In')}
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
            <input
              type="password"
              dir="ltr"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="gb-input text-left"
              required
            />
          </div>

          {error && (
            <p className="rounded-xl border border-[#9E1C22]/25 bg-[#9E1C22]/8 px-3 py-2 text-xs font-bold text-[#9E1C22]">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-[#0D0C0B] py-3 text-sm font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
          >
            {t('دخول', 'Login')}
          </button>
        </form>
      </div>
    </div>
  );
}
