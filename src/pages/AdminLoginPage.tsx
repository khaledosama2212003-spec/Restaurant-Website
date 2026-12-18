import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { hasPermission, useStore } from '../store/useStore';
import { AppPage } from '../types';
import { consumeAdminLoginNotice } from '../utils/apiAuth';

interface AdminLoginPageProps {
  portalType: 'admin' | 'cashier';
  onNavigate: (page: AppPage) => void;
}

export default function AdminLoginPage({ portalType, onNavigate }: AdminLoginPageProps) {
  const { currentUser, loginWithServer, bootstrapAdminAccount } = useStore();
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(() => consumeAdminLoginNotice());

  useEffect(() => {
    if (!currentUser) return;
    if (
      currentUser.role === 'admin' ||
      currentUser.role === 'owner' ||
      hasPermission(currentUser, 'editMenu') ||
      hasPermission(currentUser, 'viewReports')
    ) {
      onNavigate('admin');
      return;
    }
    if (currentUser.role === 'hall_cashier') {
      onNavigate('hall-cashier');
      return;
    }
    if (currentUser.role === 'delivery_cashier') {
      onNavigate('delivery-cashier');
      return;
    }
    if (
      currentUser.role === 'cashier' ||
      currentUser.role === 'delivery' ||
      hasPermission(currentUser, 'viewOrders')
    ) {
      onNavigate('cashier');
    }
  }, [currentUser, onNavigate]);

  useEffect(() => {
    let active = true;
    void fetch('/api/auth/admin-status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; setupRequired?: boolean } | null) => {
        if (active && data?.ok && data.setupRequired && portalType === 'admin') {
          setSetupRequired(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [portalType]);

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

    if (setupRequired) {
      if (password.length < 8) {
        setError(t('كلمة السر يجب أن تكون 8 أحرف على الأقل.', 'Password must be at least 8 characters.'));
        return;
      }
      if (password !== confirmPassword) {
        setError(t('كلمتا المرور غير متطابقتين.', 'Passwords do not match.'));
        return;
      }
      setLoading(true);
      try {
        const res = await bootstrapAdminAccount({ email: clean, password, confirmPassword });
        if (!res.ok) {
          setError('error' in res ? res.error : t('تعذر إعداد حساب الإدارة.', 'Admin setup failed.'));
          return;
        }
        onNavigate('admin');
      } finally {
        setLoading(false);
      }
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
        (acc.role as string) === 'owner' ||
        hasPermission(acc, 'editMenu') ||
        hasPermission(acc, 'viewReports')
      ) {
        onNavigate('admin');
      } else if (acc.role === 'hall_cashier') {
        onNavigate('hall-cashier');
      } else if (acc.role === 'delivery_cashier') {
        onNavigate('delivery-cashier');
      } else if (
        acc.role === 'cashier' ||
        acc.role === 'delivery' ||
        hasPermission(acc, 'viewOrders')
      ) {
        onNavigate('cashier');
      } else {
        setError(t('هذا الحساب لا يملك صلاحية الدخول للوحة الإدارة.', 'This account does not have admin access.'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[80vh] items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#1E1E1E]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#9C6F14]" />
          <h1 className="text-lg font-black text-neutral-900 dark:text-neutral-100">
            {setupRequired
              ? t('إعداد حساب الإدارة لأول مرة', 'First-Time Admin Setup')
              : portalType === 'cashier'
              ? t('دخول الكاشير والدليفري', 'Cashier & Delivery Sign In')
              : t('دخول لوحة الإدارة', 'Admin Dashboard Sign In')}
          </h1>
        </div>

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
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={setupRequired ? 8 : undefined}
                autoComplete={setupRequired ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="gb-input pr-10 text-left"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-2.5 flex items-center text-neutral-500"
                aria-label={t('إظهار كلمة السر', 'Toggle password visibility')}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {setupRequired && (
            <div>
              <label className="mb-1 block text-xs font-bold text-neutral-600 dark:text-neutral-300">
                {t('تأكيد كلمة المرور', 'Confirm Password')}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="gb-input text-left"
              />
            </div>
          )}

          {error && <p className="text-xs font-bold text-[#9E1C22]">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 py-3 text-sm font-extrabold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-neutral-100 dark:text-neutral-900"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {setupRequired
                ? t('إنشاء حساب الإدارة والدخول', 'Create Admin & Sign In')
                : t('دخول', 'Login')}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
