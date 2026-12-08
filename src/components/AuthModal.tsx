import React, { useState } from 'react';
import { ShieldCheck, Store, User, X } from 'lucide-react';
import { BRAND, BRAND_LOGO } from '../data/restaurant';
import { useStore } from '../store/useStore';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
}

export default function AuthModal({ open, onClose, title }: AuthModalProps) {
  const { signInWithEmail } = useStore();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      setError('يرجى إدخال بريد إلكتروني صحيح.');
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
              alt={BRAND.name}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full border border-[#D4A43A]/50 object-cover"
            />
            <div>
              <h2 className="text-base font-extrabold text-[#D4A43A]">
                {title || 'تسجيل الدخول — جيت بوئتك'}
              </h2>
              <p className="text-xs text-[#FAF6EE]/70">
                سجّل دخولك لمتابعة الطلبات، حفظ العناوين، وكسب نقاط الولاء
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#FAF6EE]/70 transition hover:bg-white/10 hover:text-white"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#12100E]/80">
              البريد الإلكتروني <span className="text-[#9E1C22]">*</span>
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
              الاسم (اختياري للحسابات الجديدة)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: محمد علي"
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
            متابعة بالبريد الإلكتروني
          </button>

          <div className="border-t border-[#12100E]/10 pt-4">
            <p className="mb-2.5 text-xs font-bold text-[#12100E]/65">
              حسابات جاهزة للمعاينة والتجربة (الصلاحية تُحدد من الخادم):
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => quickLogin('ahmed.guest@example.com', 'أحمد محمود')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-2.5 py-2 text-xs font-bold text-[#12100E] transition hover:border-[#D4A43A]"
              >
                <User className="h-3.5 w-3.5 text-[#9C6F14]" />
                <span>حساب عميل</span>
              </button>
              <button
                type="button"
                onClick={() => quickLogin('cashier@getboatk.eg', 'محمود الكاشير')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#12100E]/15 bg-[#FAF6EE] px-2.5 py-2 text-xs font-bold text-[#12100E] transition hover:border-[#D4A43A]"
              >
                <Store className="h-3.5 w-3.5 text-[#9C6F14]" />
                <span>حساب كاشير</span>
              </button>
              <button
                type="button"
                onClick={() => quickLogin(BRAND.adminOwnerEmail, 'خالد النمر (الإدارة)')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#D4A43A]/45 bg-[#D4A43A]/15 px-2.5 py-2 text-xs font-bold text-[#12100E] transition hover:bg-[#D4A43A]/30"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#9C6F14]" />
                <span>حساب الإدارة</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
