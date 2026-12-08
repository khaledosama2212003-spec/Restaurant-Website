import React, { useEffect, useState } from 'react';
import { Award, Check, LogOut, Save, User } from 'lucide-react';
import { BRANCHES, formatEgp, LOYALTY_CONFIG } from '../data/restaurant';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';

interface AccountPageProps {
  onNavigate: (page: AppPage) => void;
  onOpenAuth: () => void;
}

export default function AccountPage({ onNavigate, onOpenAuth }: AccountPageProps) {
  const { currentUser, updateMyProfile, signOut } = useStore();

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
      setPreferredBranchId(currentUser.preferredBranchId || 'downtown');
    }
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-lg py-12 text-center">
        <div className="rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8">
          <User className="mx-auto h-10 w-10 text-[#9C6F14]" />
          <h1 className="mt-3 text-xl font-black text-[#12100E]">حسابي ونقاط الولاء</h1>
          <p className="mt-1.5 text-sm text-[#12100E]/65">
            سجّل دخولك لحفظ عنوان التوصيل وأرقامك ومتابعة رصيد نقاط الولاء المكتسبة.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 rounded-xl bg-[#0D0C0B] px-6 py-3 text-sm font-extrabold text-[#D4A43A]"
          >
            تسجيل الدخول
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
    customer: 'عميل',
    cashier: 'كاشير',
    admin: 'إدارة المطعم',
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-[#9C6F14]">
            {currentUser.email} · {roleLabels[currentUser.role]}
          </p>
          <h1 className="mt-0.5 text-2xl font-black text-[#12100E]">حسابي ونقاط الولاء</h1>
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
          <span>تسجيل الخروج</span>
        </button>
      </div>

      {/* Loyalty Points Card */}
      <section className="rounded-3xl bg-[#0D0C0B] p-6 text-[#FAF6EE]">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-[#D4A43A]">
              <Award className="h-5 w-5" />
              <span className="text-xs font-extrabold">رصيد نقاط الولاء المتاح</span>
            </div>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-mono-num text-4xl font-black text-[#D4A43A]">
                {currentUser.loyaltyPoints}
              </span>
              <span className="text-sm font-bold text-[#FAF6EE]/80">
                نقطة (تعادل خصم{' '}
                <strong className="font-mono-num text-[#D4A43A]">
                  {formatEgp(currentUser.loyaltyPoints * LOYALTY_CONFIG.egpPerPointRedeemed)}
                </strong>
                )
              </span>
            </div>
            <p className="mt-2 text-xs text-[#FAF6EE]/65">
              تكسب ١ نقطة مقابل كل {LOYALTY_CONFIG.egpPerPointEarned} ج.م عند اكتمال وتوصيل طلبك، ويمكنك خصم النقاط مباشرة في صفحة إتمام الطلب.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="shrink-0 rounded-xl bg-[#D4A43A] px-5 py-3 text-xs font-extrabold text-[#0D0C0B] transition hover:bg-[#E5B84B]"
          >
            استخدم نقاطك في طلب جديد
          </button>
        </div>

        {/* Points Activity Ledger */}
        {currentUser.pointsHistory.length > 0 && (
          <div className="mt-6 border-t border-[#FAF6EE]/12 pt-4">
            <h2 className="mb-3 text-xs font-extrabold text-[#D4A43A]">سجل حركة النقاط</h2>
            <div className="space-y-2">
              {currentUser.pointsHistory.slice(0, 6).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-xl bg-[#171513] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#FAF6EE]">{entry.description}</p>
                    <p className="text-[11px] text-[#FAF6EE]/55">
                      {new Date(entry.createdAt).toLocaleString('ar-EG', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>
                  <span
                    className={`font-mono-num font-black ${
                      entry.points >= 0 ? 'text-[#D4A43A]' : 'text-[#FAF6EE]/75'
                    }`}
                  >
                    {entry.points >= 0 ? `+${entry.points}` : entry.points} نقطة
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Saved Profile Form */}
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-6"
      >
        <h2 className="text-base font-black text-[#12100E]">البيانات المحفوظة للطلبات السريعة</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#12100E]/80">الاسم</label>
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
              رقم الموبايل الأساسي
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
              رقم موبايل إضافي (اختياري)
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
            <label className="mb-1 block text-xs font-bold text-[#12100E]/80">الفرع المفضل</label>
            <select
              value={preferredBranchId}
              onChange={(e) => setPreferredBranchId(e.target.value)}
              className="gb-input"
            >
              {BRANCHES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#12100E]/80">
            العنوان التفصيلي المحفوظ
          </label>
          <textarea
            rows={2}
            value={savedAddress}
            onChange={(e) => setSavedAddress(e.target.value)}
            placeholder="الشارع، رقم العمارة، الدور، الشقة، علامة مميزة..."
            className="gb-input resize-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D0C0B] px-5 py-3 text-xs font-extrabold text-[#D4A43A] transition hover:bg-[#1E1A16]"
          >
            <Save className="h-4 w-4" />
            <span>حفظ البيانات</span>
          </button>
          {savedMsg && (
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1B6B3A]">
              <Check className="h-4 w-4" />
              <span>تم الحفظ بنجاح</span>
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
