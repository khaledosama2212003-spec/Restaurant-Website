import React, { useState } from 'react';
import { ShieldCheck, Store, User, X } from 'lucide-react';
import { BRAND, BRAND_LOGO } from '../data/restaurant';
import { useLanguage } from '../i18n/LanguageContext';
import { useStore } from '../store/useStore';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
}

export default function AuthModal({ open, onClose, title }: AuthModalProps) {
  const { signInWithEmail } = useStore();
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      setError(t('يرجى إدخال بريد إلكتروني صحيح.', 'Please enter a valid email address.'));
      return;
    }
    setError('');
    signInWithEmail(clean, name.trim());
    onClose();
  };

  const quickLogin = (presetEmail: string, presetName: string) => {
    signInWithEmail(presetEmail, presetName);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0C0B]/80 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#D4A43A]/35 bg-[#FFFDF9] text-[#12100E] shadow-2xl">
        <div className="flex items-center justify-between bg-[#0D0C0B] px-5 py-4 text-[#FAF6EE]">
          <div className="flex items-center gap-3">
            <img
              src={BRAND_LOGO}
              alt={t(BRAND.name, BRAND.englishName)}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full border border-[#D4A43A]/50 object-cover"
            />
            <div>
              <h2 className="text-base font-extrabold text-[#D4A43A]">
                {title || t('تسجيل الدخول — جيت بوئتك', 'Sign In — Get Boatk')}
              </h2>
              <p className="text-xs text-[#FAF6EE]/70">
                {t(
                  'سجّل دخولك لمتابعة الطلبات، حفظ العناوين، وجمع أختام كارت الولاء',
                  'Sign in to track orders, save addresses, and collect Loyalty Card stamps'
                )}
              </p>
            </div>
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
            <label className="mb-1.5 block text-xs font-bold text-[#12100E]/80">
              {t('البريد الإلكتروني', 'Email Address')} <span className="text-[#9E1C22]">*</span>
            </label>
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="gb-input text-left"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#12100E]/80">
              {t('الاسم (اختياري للحسابات الجديدة)', 'Name (optional for new accounts)')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('مثال: محمد علي', 'e.g., Mohamed Ali')}
              className="gb-input"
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
            {t('متابعة بالبريد الإلكتروني', 'Continue with Email')}
          </button>

          <div className="border-t border-[#12100E]/10 pt-4">
            <p className="mb-2.5 text-xs font-bold text-[#12100E]/65">
              {t(
                'حسابات جاهزة للمعاينة والتجربة:',
                'Quick preview demo accounts:'
              )}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => quickLogin('ahmed.guest@example.com', 'أحمد محمود')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-2.5 py-2 text-xs font-bold text-[#12100E] transition hover:border-[#D4A43A]"
              >
                <User className="h-3.5 w-3.5 text-[#9C6F14]" />
                <span>{t('حساب عميل', 'Customer')}</span>
              </button>
              <button
                type="button"
                onClick={() => quickLogin('cashier@getboatk.eg', 'محمود الكاشير')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-2.5 py-2 text-xs font-bold text-[#12100E] transition hover:border-[#D4A43A]"
              >
                <Store className="h-3.5 w-3.5 text-[#9C6F14]" />
                <span>{t('حساب كاشير', 'Cashier')}</span>
              </button>
              <button
                type="button"
                onClick={() => quickLogin(BRAND.adminOwnerEmail, 'خالد النمر (الإدارة)')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/15 px-2.5 py-2 text-xs font-bold text-[#12100E] transition hover:bg-[#D4A43A]/30"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#9C6F14]" />
                <span>{t('حساب الإدارة', 'Admin')}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
