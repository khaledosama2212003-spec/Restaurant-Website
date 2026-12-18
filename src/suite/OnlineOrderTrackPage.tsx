import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Gift,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { formatEgp } from '../data/restaurant';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';
import {
  lookupLoyaltyByPhone,
  submitPublicPosOrder,
  trackPublicOrder,
  validateSuiteCoupon,
} from './suiteApi';

interface OnlineOrderTrackPageProps {
  initialMode?: 'order' | 'track';
  onNavigate: (page: AppPage) => void;
}

const STEPS = [
  { id: 'new', label: 'تم استلام طلبك' },
  { id: 'preparing', label: 'قيد التحضير' },
  { id: 'delivering', label: 'مع الطيار' },
  { id: 'delivered', label: 'تم التوصيل' },
];

export default function OnlineOrderTrackPage({
  initialMode = 'order',
  onNavigate,
}: OnlineOrderTrackPageProps) {
  const { menuItems, categories, currentUser } = useStore();
  const [mode, setMode] = useState<'order' | 'track'>(initialMode);
  const [selectedCat, setSelectedCat] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<{ productId: string; name: string; price: number; qty: number; note: string }[]>([]);

  const [name, setName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'visa' | 'fawry'>('cash');
  const [notes, setNotes] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');

  const [loyaltyPoints, setLoyaltyPoints] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orderErr, setOrderErr] = useState('');

  // Tracking state
  const [trackCode, setTrackCode] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<any>(null);
  const [trackErr, setTrackErr] = useState('');

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const code = sp.get('code');
    if (code) {
      setMode('track');
      setTrackCode(code);
      handleTrack(code);
    }
  }, []);

  // Auto-refresh live tracking every 6 seconds without page reload
  useEffect(() => {
    if (mode !== 'track' || !trackCode.trim()) return;
    const t = window.setInterval(() => {
      handleTrack(trackCode, true);
    }, 6000);
    return () => window.clearInterval(t);
  }, [mode, trackCode]);

  const subtotal = useMemo(() => cart.reduce((s, x) => s + x.price * x.qty, 0), [cart]);
  const finalTotal = Math.max(0, subtotal - (appliedCoupon?.discount || 0));

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((m) => {
      if (selectedCat !== 'all' && m.category !== selectedCat) return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || (m.nameEn || '').toLowerCase().includes(q);
    });
  }, [menuItems, selectedCat, search]);

  const addItem = (item: any) => {
    setCart((prev) => {
      const idx = prev.findIndex((p) => p.productId === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { productId: item.id, name: item.name, price: Number(item.price) || 0, qty: 1, note: '' }];
    });
  };

  const changeQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((p) => (p.productId === productId ? { ...p, qty: p.qty + delta } : p))
        .filter((p) => p.qty > 0)
    );
  };

  const handleCheckCoupon = async () => {
    setCouponMsg('');
    const res = await validateSuiteCoupon(couponInput.trim(), subtotal, 'delivery');
    if (!res.ok) {
      setAppliedCoupon(null);
      setCouponMsg(res.error || 'الكود غلط او منتهي');
      return;
    }
    setAppliedCoupon({ code: couponInput.trim().toUpperCase(), discount: res.data?.discountAmount || 0 });
    setCouponMsg(`✅ تم تطبيق الخصم: ${res.data?.discountAmount || 0}ج`);
  };

  const handleLookupLoyalty = async () => {
    const clean = phone.replace(/[^\d]/g, '');
    if (clean.length < 8) return;
    const res = await lookupLoyaltyByPhone(clean);
    if (res.ok && res.data?.account) {
      setLoyaltyPoints(res.data.account.points);
    } else {
      setLoyaltyPoints(0);
    }
  };

  const handleTrack = async (codeOverride?: string, silent = false) => {
    const target = (codeOverride ?? trackCode).trim();
    if (!target) return;
    if (!silent) setTrackErr('');
    const res = await trackPublicOrder(target);
    if (!res.ok) {
      if (!silent) {
        setTrackedOrder(null);
        setTrackErr(res.error || 'لم يتم العثور على الطلب');
      }
      return;
    }
    setTrackedOrder(res.order);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderErr('');
    if (cart.length === 0) { setOrderErr('اختر أصناف أولاً'); return; }
    if (!phone.trim() || !address.trim()) { setOrderErr('اكتب رقم الموبايل والعنوان'); return; }
    setSubmitting(true);
    const res = await submitPublicPosOrder({
      type: 'delivery',
      customerName: name.trim() || 'عميل أونلاين',
      customerPhone: phone.trim(),
      customerAddress: address.trim(),
      paymentMethod: payMethod,
      couponCode: appliedCoupon?.code,
      notes,
      items: cart.map((c) => ({ productId: c.productId, name: c.name, price: c.price, qty: c.qty, note: c.note })),
    });
    setSubmitting(false);
    if (!res.ok || !res.data) {
      setOrderErr(res.error || 'تعذر إرسال الطلب');
      return;
    }
    const code = res.data.trackingCode;
    setTrackCode(code);
    setCart([]);
    setAppliedCoupon(null);
    setMode('track');
    await handleTrack(code);
  };

  const activeStepIdx = trackedOrder
    ? Math.max(0, STEPS.findIndex((s) => s.id === trackedOrder.status))
    : 0;
  const elapsedMin = trackedOrder
    ? Math.floor((Date.now() - new Date(trackedOrder.openedAt).getTime()) / 60000)
    : 0;
  const isLate = trackedOrder && trackedOrder.status !== 'delivered' && elapsedMin > 45;

  return (
    <div dir="rtl" className="space-y-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#D4A43A]/30 bg-[#0D0C0B] p-5 text-[#FAF6EE]">
        <div>
          <h1 className="text-2xl font-black text-[#FAF6EE]">اطلب أونلاين وتتبّع طلبك</h1>
          <p className="mt-0.5 text-xs font-bold text-[#D4A43A]">
            الدفع كاش أو فيزا عبر Paymob أو فوري — وتحديث تلقائي لحالة الطلب
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('order')}
            className={`rounded-xl px-4 py-2.5 text-xs font-black ${mode === 'order' ? 'bg-[#D4A43A] text-[#0D0C0B]' : 'bg-white/10 text-white'}`}
          >
            اطلب الآن
          </button>
          <button
            type="button"
            onClick={() => setMode('track')}
            className={`rounded-xl px-4 py-2.5 text-xs font-black ${mode === 'track' ? 'bg-[#D4A43A] text-[#0D0C0B]' : 'bg-white/10 text-white'}`}
          >
            تتبع طلبي
          </button>
        </div>
      </div>

      {mode === 'track' ? (
        <div className="mx-auto max-w-2xl space-y-5 rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-6 shadow-sm">
          <form
            onSubmit={(e) => { e.preventDefault(); handleTrack(); }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder="اكتب رقم الطلب مثل #5"
              className="gb-input flex-1 text-center font-mono-num text-base font-black"
            />
            <button type="submit" className="rounded-xl bg-[#0D0C0B] px-6 py-2.5 text-sm font-black text-[#D4A43A]">
              تتبع
            </button>
          </form>

          {trackErr && <p className="rounded-xl bg-red-50 p-3 text-center text-xs font-extrabold text-[#9E1C22]">{trackErr}</p>}

          {trackedOrder && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAF6EE] p-4">
                <div>
                  <p className="text-xs font-bold text-[#9C6F14]">رقم الطلب</p>
                  <p className="font-mono-num text-2xl font-black text-[#12100E]">{trackedOrder.invoiceNumber}</p>
                </div>
                <div className="text-left">
                  {trackedOrder.status === 'delivered' ? (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-[#1B6B3A] px-3 py-1.5 text-xs font-black text-white">
                      <CheckCircle2 className="h-4 w-4" /> تم التوصيل بنجاح
                    </span>
                  ) : (
                    <span className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black ${isLate ? 'bg-[#9E1C22] text-white' : 'bg-[#D4A43A] text-[#0D0C0B]'}`}>
                      <Clock className="h-4 w-4" />
                      {isLate ? `طلب متأخر (${elapsedMin} دقيقة)` : `هيوصلك خلال ${trackedOrder.etaMinutes || 35} دقيقة`}
                    </span>
                  )}
                </div>
              </div>

              {/* 4-Step Live Progress */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {STEPS.map((st, idx) => {
                  const done = idx <= activeStepIdx || trackedOrder.status === 'delivered';
                  return (
                    <div
                      key={st.id}
                      className={`rounded-2xl border-2 p-3 text-center transition ${
                        done ? 'border-[#1B6B3A] bg-[#1B6B3A]/10 text-[#1B6B3A]' : 'border-[#12100E]/10 bg-white text-[#12100E]/45'
                      }`}
                    >
                      <div className={`mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full text-xs font-black ${done ? 'bg-[#1B6B3A] text-white' : 'bg-[#12100E]/10'}`}>
                        {done ? '✓' : idx + 1}
                      </div>
                      <p className="text-xs font-black">{st.label}</p>
                    </div>
                  );
                })}
              </div>

              {trackedOrder.driverName && (
                <div className="flex items-center gap-2 rounded-xl border border-purple-200 bg-purple-50 px-4 py-3 text-xs font-black text-purple-900">
                  <Truck className="h-4 w-4" />
                  <span>الطيار: {trackedOrder.driverName}</span>
                </div>
              )}

              <div className="space-y-1.5 border-t border-[#12100E]/10 pt-4">
                <p className="text-xs font-black text-[#12100E]/70">ملخص الأصناف:</p>
                {(trackedOrder.items || []).map((it: any, i: number) => (
                  <div key={i} className="flex justify-between text-sm font-bold">
                    <span>{it.qty}× {it.name} {it.kitchenReady ? '✅' : ''}</span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-dashed border-[#12100E]/20 pt-2 text-base font-black">
                  <span>الإجمالي</span>
                  <span className="font-mono-num">{formatEgp(trackedOrder.total, 'ar')}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('review' as AppPage)}
                className="w-full rounded-xl bg-[#D4A43A] py-3 text-sm font-black text-[#0D0C0B]"
              >
                قيّم تجربتك معانا ⭐
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Menu Picker */}
          <div className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#12100E]/40" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ابحث في المنيو..."
                  className="gb-input pr-9"
                />
              </div>
              <select value={selectedCat} onChange={(e) => setSelectedCat(e.target.value)} className="gb-input !w-auto">
                <option value="all">كل الأقسام</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredMenu.map((item) => {
                const inCart = cart.find((c) => c.productId === item.id);
                return (
                  <div key={item.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#12100E]/10 bg-[#FFFDF9] p-3.5 shadow-sm">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black text-[#12100E]">{item.name}</p>
                      <p className="mt-0.5 font-mono-num text-xs font-extrabold text-[#9C6F14]">{formatEgp(item.price, 'ar')}</p>
                    </div>
                    {inCart ? (
                      <div className="flex items-center gap-1.5 rounded-xl bg-[#0D0C0B] p-1 text-[#D4A43A]">
                        <button type="button" onClick={() => changeQty(item.id, -1)} className="rounded-lg p-1 hover:bg-white/10"><Minus className="h-4 w-4" /></button>
                        <span className="min-w-[20px] text-center font-mono-num text-xs font-black">{inCart.qty}</span>
                        <button type="button" onClick={() => changeQty(item.id, 1)} className="rounded-lg p-1 hover:bg-white/10"><Plus className="h-4 w-4" /></button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addItem(item)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#D4A43A] px-3.5 py-2 text-xs font-black text-[#0D0C0B]"
                      >
                        <Plus className="h-4 w-4" /> أضف
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Checkout Form */}
          <form onSubmit={handleSubmitOrder} className="h-fit space-y-3 rounded-3xl border border-[#D4A43A]/40 bg-[#FFFDF9] p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-black">
              <ShoppingBag className="h-5 w-5 text-[#9C6F14]" />
              <span>سلة الطلب ({cart.reduce((s, c) => s + c.qty, 0)})</span>
            </h2>

            {cart.length === 0 ? (
              <p className="rounded-xl bg-[#FAF6EE] p-4 text-center text-xs font-bold text-[#12100E]/60">اضف أصناف من المنيو</p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {cart.map((c) => (
                  <div key={c.productId} className="flex items-center justify-between rounded-xl bg-[#FAF6EE] px-3 py-2 text-xs font-bold">
                    <span className="truncate">{c.qty}× {c.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num">{formatEgp(c.price * c.qty, 'ar')}</span>
                      <button type="button" onClick={() => changeQty(c.productId, -c.qty)} className="text-[#9E1C22]"><X className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="الاسم" className="gb-input" />
            <div className="flex gap-2">
              <input
                type="tel"
                dir="ltr"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={handleLookupLoyalty}
                placeholder="01XXXXXXXXX"
                className="gb-input flex-1 text-left font-mono-num"
              />
              <button type="button" onClick={handleLookupLoyalty} className="rounded-xl border border-[#D4A43A]/40 bg-[#FAF6EE] px-3 text-xs font-black text-[#9C6F14]" title="رصيد النقاط">
                <Gift className="h-4 w-4" />
              </button>
            </div>
            {loyaltyPoints !== null && (
              <p className="text-[11px] font-black text-[#1B6B3A]">🎁 رصيد نقاطك الحالي: {loyaltyPoints} نقطة</p>
            )}
            <textarea required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="العنوان بالتفصيل..." rows={2} className="gb-input" />

            {/* Coupon */}
            <div className="flex gap-2">
              <input type="text" dir="ltr" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} placeholder="كود الخصم: ELMOTAM10" className="gb-input flex-1 text-left text-xs font-bold uppercase" />
              <button type="button" onClick={handleCheckCoupon} className="inline-flex items-center gap-1 rounded-xl bg-[#0D0C0B] px-3 text-xs font-black text-[#D4A43A]">
                <Tag className="h-3.5 w-3.5" /> تطبيق
              </button>
            </div>
            {couponMsg && <p className={`text-xs font-bold ${appliedCoupon ? 'text-[#1B6B3A]' : 'text-[#9E1C22]'}`}>{couponMsg}</p>}

            {/* Payment Method */}
            <div className="grid grid-cols-3 gap-2">
              {([['cash', 'كاش'], ['visa', 'فيزا Paymob'], ['fawry', 'فوري']] as const).map(([m, lbl]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`rounded-xl border py-2 text-[11px] font-black ${payMethod === m ? 'border-[#0D0C0B] bg-[#0D0C0B] text-[#D4A43A]' : 'border-[#12100E]/15 bg-white'}`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات إضافية..." className="gb-input" />

            <div className="space-y-1 border-t border-dashed border-[#12100E]/20 pt-3 text-sm">
              <div className="flex justify-between"><span>المجموع</span><span className="font-mono-num">{formatEgp(subtotal, 'ar')}</span></div>
              {appliedCoupon && <div className="flex justify-between text-[#1B6B3A]"><span>خصم ({appliedCoupon.code})</span><span className="font-mono-num">-{formatEgp(appliedCoupon.discount, 'ar')}</span></div>}
              <div className="flex justify-between text-base font-black"><span>الإجمالي</span><span className="font-mono-num">{formatEgp(finalTotal, 'ar')}</span></div>
            </div>

            {orderErr && <p className="text-xs font-black text-[#9E1C22]">{orderErr}</p>}

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full rounded-xl bg-[#D4A43A] py-3.5 text-sm font-black text-[#0D0C0B] disabled:opacity-50"
            >
              {submitting ? 'جارٍ الإرسال...' : 'تأكيد وإرسال الطلب'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
