import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Minus, Plus, Send, ShoppingBag, X } from 'lucide-react';
import { formatEgp } from '../data/restaurant';
import { useStore } from '../store/useStore';
import { fetchSuitePublic, submitPublicPosOrder } from './suiteApi';

interface QrTableOrderBarProps {
  tableCode: string;
}

interface ExtraOption {
  id: string;
  name: string;
  price: number;
}

interface CartLine {
  productId: string;
  name: string;
  price: number;
  qty: number;
  note: string;
  extras: { extraId: string; name: string; price: number; qty: number }[];
}

const FALLBACK_EXTRAS: ExtraOption[] = [
  { id: 'ext_cheese', name: 'جبنة زيادة', price: 15 },
  { id: 'ext_toumia', name: 'ثومية', price: 10 },
  { id: 'ext_fries', name: 'بطاطس', price: 25 },
  { id: 'ext_spicy', name: 'سبايسي', price: 0 },
];

export default function QrTableOrderBar({ tableCode }: QrTableOrderBarProps) {
  const { menuItems } = useStore();
  const [open, setOpen] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [availableExtras, setAvailableExtras] = useState<ExtraOption[]>(FALLBACK_EXTRAS);
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetchSuitePublic().then((res) => {
      if (cancelled || !res.ok || !res.data?.extras || res.data.extras.length === 0) return;
      setAvailableExtras(res.data.extras);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const total = useMemo(
    () =>
      cart.reduce((s, c) => {
        const extrasSum = (c.extras || []).reduce((es, ex) => es + ex.price * ex.qty, 0);
        return s + (c.price + extrasSum) * c.qty;
      }, 0),
    [cart]
  );

  const add = (m: { id: string; name: string; price: number }) => {
    setCart((prev) => {
      const i = prev.findIndex((x) => x.productId === m.id);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      return [...prev, { productId: m.id, name: m.name, price: Number(m.price) || 0, qty: 1, note: '', extras: [] }];
    });
  };

  const changeQty = (id: string, d: number) => {
    setCart((prev) => prev.map((x) => (x.productId === id ? { ...x, qty: x.qty + d } : x)).filter((x) => x.qty > 0));
  };

  const toggleExtra = (productId: string, extra: ExtraOption) => {
    setCart((prev) =>
      prev.map((line) => {
        if (line.productId !== productId) return line;
        const exists = line.extras.some((e) => e.extraId === extra.id);
        return {
          ...line,
          extras: exists
            ? line.extras.filter((e) => e.extraId !== extra.id)
            : [...line.extras, { extraId: extra.id, name: extra.name, price: extra.price, qty: 1 }],
        };
      })
    );
  };

  const sendOrder = async () => {
    if (cart.length === 0) return;
    setSending(true);
    setErrorMsg('');
    const res = await submitPublicPosOrder({
      type: 'hall',
      tableCode,
      notes,
      items: cart,
    });
    setSending(false);
    if (res.ok) {
      setCart([]);
      setNotes('');
      setDoneMsg(
        res.data?.addedToExisting
          ? `✅ تم إضافة طلبك الجديد على فاتورة طاولة ${tableCode} ونزل للمطبخ!`
          : `✅ تم إرسال طلبك لكاشير الصالة والمطبخ (رقم ${res.data?.trackingCode})!`
      );
      window.setTimeout(() => setDoneMsg(''), 6000);
      setOpen(false);
    } else {
      setErrorMsg(res.error || 'تعذر إرسال الطلب، حاول مرة أخرى');
    }
  };

  return (
    <>
      <div dir="rtl" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[#D4A43A] bg-[#0D0C0B] px-4 py-3 text-[#FAF6EE] shadow-md">
        <div>
          <p className="text-xs font-bold text-[#D4A43A]">وضع الطلب من الطاولة عبر QR</p>
          <p className="text-base font-black">طاولة {tableCode} — اطلب أو أضف أصناف مباشرة للمطبخ</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#D4A43A] px-4 py-2.5 text-xs font-black text-[#0D0C0B]"
        >
          <ShoppingBag className="h-4 w-4" />
          طلب للطاولة {cart.length > 0 ? `(${cart.reduce((s, x) => s + x.qty, 0)})` : ''}
        </button>
      </div>

      {doneMsg && (
        <div dir="rtl" className="mb-4 flex items-center gap-2 rounded-2xl border border-[#1B6B3A]/40 bg-[#1B6B3A]/10 px-4 py-3 text-sm font-black text-[#1B6B3A]">
          <CheckCircle2 className="h-5 w-5" />
          <span>{doneMsg}</span>
        </div>
      )}

      {open && (
        <div dir="rtl" className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-[#FFFDF9] sm:rounded-3xl">
            <div className="flex items-center justify-between bg-[#0D0C0B] px-5 py-3.5 text-[#FAF6EE]">
              <h3 className="text-base font-black">طلب مباشر — طاولة {tableCode}</h3>
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {menuItems.map((m) => {
                  const found = cart.find((c) => c.productId === m.id);
                  return (
                    <div key={m.id} className="space-y-2 rounded-xl border border-[#12100E]/10 bg-[#FAF6EE] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black">{m.name}</p>
                          <p className="font-mono-num text-[11px] font-bold text-[#9C6F14]">{formatEgp(m.price, 'ar')}</p>
                        </div>
                        {found ? (
                          <div className="flex items-center gap-1 rounded-lg bg-[#0D0C0B] p-1 text-[#D4A43A]">
                            <button type="button" onClick={() => changeQty(m.id, -1)}><Minus className="h-3.5 w-3.5" /></button>
                            <span className="min-w-[16px] text-center font-mono-num text-xs font-black">{found.qty}</span>
                            <button type="button" onClick={() => changeQty(m.id, 1)}><Plus className="h-3.5 w-3.5" /></button>
                          </div>
                        ) : (
                          <button type="button" onClick={() => add(m)} className="rounded-lg bg-[#D4A43A] px-2.5 py-1.5 text-xs font-black text-[#0D0C0B]">+</button>
                        )}
                      </div>

                      {found && availableExtras.length > 0 && (
                        <div className="flex flex-wrap gap-1 border-t border-[#12100E]/10 pt-1.5">
                          {availableExtras.slice(0, 6).map((ex) => {
                            const selected = found.extras.some((e) => e.extraId === ex.id);
                            return (
                              <button
                                key={ex.id}
                                type="button"
                                onClick={() => toggleExtra(m.id, ex)}
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition ${
                                  selected
                                    ? 'border-[#9E1C22] bg-[#9E1C22] text-white'
                                    : 'border-[#12100E]/15 bg-white text-[#12100E]'
                                }`}
                              >
                                {ex.name}{ex.price > 0 ? ` +${ex.price}ج` : ''}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظات للمطبخ (بدون بصل، سبايسي...)" className="gb-input" />
              {errorMsg && <p className="text-xs font-black text-[#9E1C22]">{errorMsg}</p>}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#12100E]/10 bg-[#FAF6EE] p-4">
              <div>
                <p className="text-[11px] font-bold text-[#12100E]/60">الإجمالي</p>
                <p className="font-mono-num text-lg font-black">{formatEgp(total, 'ar')}</p>
              </div>
              <button
                type="button"
                disabled={sending || cart.length === 0}
                onClick={sendOrder}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1B6B3A] px-6 py-3 text-sm font-black text-white disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {sending ? 'جارٍ الإرسال...' : 'إرسال الطلب'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
