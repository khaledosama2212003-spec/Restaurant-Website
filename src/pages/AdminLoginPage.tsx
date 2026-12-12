import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { hasPermission, useStore } from '../store/useStore';
import { AppPage } from '../types';
import { consumeAdminLoginNotice } from '../utils/apiAuth';

interface AdminLoginPageProps {
  portalType: 'admin' | 'cashier';
  onNavigate: (page: AppPage) => void;
}

export default function AdminLoginPage({ onNavigate }: AdminLoginPageProps) {
  const { currentUser, loginWithServer } = useStore();
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(() => consumeAdminLoginNotice());

  useEffect(() => {
    if (!currentUser) return;
    if (
      currentUser.role === 'admin' ||
      hasPermission(currentUser, 'editMenu') ||
      hasPermission(currentUser, 'viewReports')
    ) {
      onNavigate('admin');
      return;
    }
    if (
      currentUser.role === 'cashier' ||
      currentUser.role === 'delivery' ||
      hasPermission(currentUser, 'viewOrders')
    ) {
      onNavigate('cashier');
      return;
    }
    onNavigate('account');
  }, [currentUser, onNavigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setError(t('يرجى إدخال بريد إلكتروني صحيح.', 'Please enter a valid email address.'));
      return;
    }
    if (!password.trim()) {
      setError(t('يرجى إدخال كلمة المرور.', 'Please enter password.'));
      return;
    }

    setLoading(true);
    try {
      const res = await loginWithServer(clean, password);
      if (!res.ok) {
        setError('error' in res ? res.error : t('تعذر تسجيل الدخول.', 'Sign in failed.'));
        return;
      }

      const acc = res.user;
      if (
        acc.role === 'admin' ||
        hasPermission(acc, 'editMenu') ||
        hasPermission(acc, 'viewReports')
      ) {
        onNavigate('admin');
      } else if (
        acc.role === 'cashier' ||
        acc.role === 'delivery' ||
        hasPermission(acc, 'viewOrders')
      ) {
        onNavigate('cashier');
      } else {
        onNavigate('account');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[80vh] items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#1E1E1E]">
        <h1 className="text-lg font-black text-neutral-900 dark:text-neutral-100">
          {t('تسجيل الدخول', 'Sign In')}
        </h1>

        {notice && (
          <p className="mt-3 rounded-xl border border-[#1B6B3A]/30 bg-[#1B6B3A]/10 px-3 py-2 text-xs font-bold text-[#1B6B3A]">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-neutral-600 dark:text-neutral-300">
              {t('البريد الإلكتروني', 'Email')}
            </label>
            <input
              type="email"
              dir="ltr"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@domain.com"
              className="gb-input text-left"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-neutral-600 dark:text-neutral-300">
              {t('كلمة المرور', 'Password')}
            </label>
            <input
              type="password"
              dir="ltr"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="gb-input text-left"
            />
          </div>

          {error && <p className="text-xs font-bold text-[#9E1C22]">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 py-3 text-sm font-extrabold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-neutral-100 dark:text-neutral-900"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{t('دخول', 'Login')}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
