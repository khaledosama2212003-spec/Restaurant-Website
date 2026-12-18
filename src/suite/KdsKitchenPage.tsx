import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChefHat,
  Clock,
  LogOut,
  PauseCircle,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { AppPage } from '../types';
import { formatElapsedHms, getElapsedMinutes } from '../pos/posApi';
import { usePosData } from '../pos/usePosData';
import { playOrderChime } from './suiteApi';

interface KdsKitchenPageProps {
  onNavigate: (page: AppPage) => void;
}

export default function KdsKitchenPage({ onNavigate }: KdsKitchenPageProps) {
  const { currentUser, signOut } = useStore();
  const isStaff = Boolean(currentUser && currentUser.role !== 'customer');
  const { state, refresh, saveOrder } = usePosData(isStaff);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [filterType, setFilterType] = useState<'all' | 'hall' | 'delivery'>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevOrderIdsRef = useRef<Set<string>>(new Set());
  const [toast, setToast] = useState('');

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Poll faster on KDS (every 5 seconds)
  useEffect(() => {
    if (!isStaff) return;
    const t = window.setInterval(() => { refresh(); }, 5000);
    return () => window.clearInterval(t);
  }, [isStaff, refresh]);

  const activeOrders = useMemo(() => {
    return (state.orders || [])
      .filter((o) => {
        if (['closed', 'voided', 'delivered'].includes(o.status)) return false;
        if (filterType !== 'all' && o.type !== filterType) return false;
        const visibleItems = (o.items || []).filter((it) => !it.voided);
        return visibleItems.length > 0;
      })
      .sort((a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime());
  }, [state.orders, filterType]);

  // Chime on new arriving orders
  useEffect(() => {
    const currentIds = new Set(activeOrders.map((o) => o.id));
    if (prevOrderIdsRef.current.size > 0) {
      let hasNew = false;
      currentIds.forEach((id) => {
        if (!prevOrderIdsRef.current.has(id)) hasNew = true;
      });
      if (hasNew && soundEnabled) {
        playOrderChime('new');
        setToast('🔔 وصل أوردر جديد للمطبخ!');
        window.setTimeout(() => setToast(''), 4000);
      }
    }
    prevOrderIdsRef.current = currentIds;
  }, [activeOrders, soundEnabled]);

  const toggleItemReady = async (order: any, lineId: string) => {
    const nextItems = (order.items || []).map((it: any) => {
      if (it.lineId !== lineId) return it;
      if (it.hold?.active) return it; // Held items cannot be cooked yet
      return { ...it, kitchenReady: !it.kitchenReady };
    });
    const prepItems = nextItems.filter((it: any) => !it.voided && !it.hold?.active);
    const allReady = prepItems.length > 0 && prepItems.every((it: any) => it.kitchenReady);
    const nextStatus =
      order.type === 'delivery'
        ? allReady
          ? 'preparing'
          : order.status === 'new'
          ? 'preparing'
          : order.status
        : order.status;

    const updated = {
      ...order,
      items: nextItems,
      status: nextStatus,
      kitchenAllReady: allReady,
      kitchenReadyAt: allReady ? new Date().toISOString() : '',
    };
    const res = await saveOrder(updated);
    if (res.ok && allReady) {
      if (soundEnabled) playOrderChime('ready');
      setToast(`✅ الأوردر ${order.invoiceNumber} جاهز للتسليم!`);
      window.setTimeout(() => setToast(''), 5000);
    }
  };

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-[#12100E]/10 bg-[#FFFDF9] p-8 text-center shadow-sm">
        <ChefHat className="mx-auto h-12 w-12 text-[#9C6F14]" />
        <h2 className="mt-3 text-xl font-black">شاشة المطبخ KDS</h2>
        <p className="mt-1 text-sm text-[#12100E]/70">يرجى تسجيل الدخول بحساب موظف أو إدارة لفتح شاشة المطبخ.</p>
        <button
          type="button"
          onClick={() => onNavigate('admin-login')}
          className="mt-5 rounded-xl bg-[#0D0C0B] px-6 py-3 text-sm font-black text-[#D4A43A]"
        >
          تسجيل الدخول
        </button>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#0D0C0B] text-[#FAF6EE] -mx-3 -mt-4 px-4 py-4 sm:-mx-6 sm:px-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4A43A]/30 bg-[#171512] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D4A43A] text-[#0D0C0B]">
            <ChefHat className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-black text-[#FAF6EE]">شاشة المطبخ (KDS)</h1>
            <p className="text-xs font-bold text-[#D4A43A]">
              الأوردرات النشطة: {activeOrders.length} · تحديث تلقائي كل 5 ثوانٍ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'hall', 'delivery'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterType(k)}
              className={`rounded-xl px-4 py-2.5 text-xs font-black transition ${
                filterType === k
                  ? 'bg-[#D4A43A] text-[#0D0C0B]'
                  : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
              }`}
            >
              {k === 'all' ? 'الكل' : k === 'hall' ? 'صالة / QR' : 'دليفري / أونلاين'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-bold"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-[#D4A43A]" /> : <VolumeX className="h-4 w-4 text-red-400" />}
            {soundEnabled ? 'الصوت مفعّل' : 'مكتوم'}
          </button>
          <button
            type="button"
            onClick={() => refresh()}
            className="rounded-xl border border-white/15 bg-white/5 p-2.5 hover:bg-white/10"
            title="تحديث"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="rounded-xl border border-[#D4A43A]/40 px-3 py-2.5 text-xs font-bold text-[#D4A43A]"
          >
            الإدارة
          </button>
          <button
            type="button"
            onClick={() => { signOut(); onNavigate('home'); }}
            className="rounded-xl bg-red-600/20 p-2.5 text-red-300"
            title="خروج"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-[#D4A43A] bg-[#D4A43A]/20 px-4 py-3 text-sm font-black text-[#FAF6EE]">
          <Bell className="h-5 w-5 text-[#D4A43A]" />
          <span>{toast}</span>
        </div>
      )}

      {activeOrders.length === 0 ? (
        <div className="rounded-3xl border border-white/10 bg-[#171512] p-16 text-center">
          <ChefHat className="mx-auto h-14 w-14 text-white/25" />
          <p className="mt-3 text-lg font-black text-white/70">لا توجد أوردرات قيد التحضير حالياً</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeOrders.map((order: any) => {
            const elapsedMin = getElapsedMinutes(order.openedAt, nowMs);
            const items = (order.items || []).filter((it: any) => !it.voided);
            const activeItems = items.filter((it: any) => !it.hold?.active);
            const heldItems = items.filter((it: any) => it.hold?.active);
            const allReady = activeItems.length > 0 && activeItems.every((it: any) => it.kitchenReady);

            const timerColor =
              elapsedMin > 45
                ? 'bg-red-600 text-white'
                : elapsedMin > 20
                ? 'bg-amber-500 text-black'
                : 'bg-emerald-600 text-white';

            return (
              <div
                key={order.id}
                className={`flex flex-col overflow-hidden rounded-3xl border-2 transition ${
                  allReady
                    ? 'border-emerald-400 bg-emerald-950/60 shadow-lg shadow-emerald-900/40'
                    : elapsedMin > 45
                    ? 'border-red-500 bg-[#1E1414]'
                    : 'border-[#D4A43A]/40 bg-[#171512]'
                }`}
              >
                {/* Card Header */}
                <div
                  className={`flex items-center justify-between px-4 py-3 ${
                    allReady ? 'bg-emerald-600 text-white' : 'bg-[#0D0C0B] text-[#FAF6EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-2xl font-black">{order.invoiceNumber}</span>
                      <span className="rounded-lg bg-white/15 px-2.5 py-0.5 text-xs font-black">
                        {order.type === 'hall'
                          ? `طاولة ${order.tableCode || '-'}`
                          : 'دليفري'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-bold opacity-80">
                      {new Date(order.openedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                      {order.customerName ? ` · ${order.customerName}` : ''}
                    </p>
                  </div>

                  <div className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono-num text-sm font-black ${timerColor}`}>
                    <Clock className="h-4 w-4" />
                    <span>{formatElapsedHms(order.openedAt, nowMs)}</span>
                  </div>
                </div>

                {allReady && (
                  <div className="bg-emerald-500 px-4 py-2 text-center text-sm font-black text-black">
                    ✅ الاوردر جاهز للتسليم — تم تنبيه الكاشير
                  </div>
                )}

                {/* Active Kitchen Items */}
                <div className="flex-1 space-y-2.5 p-4">
                  {activeItems.map((it: any) => (
                    <button
                      key={it.lineId}
                      type="button"
                      onClick={() => toggleItemReady(order, it.lineId)}
                      className={`w-full rounded-2xl border-2 p-3.5 text-right transition ${
                        it.kitchenReady
                          ? 'border-emerald-400 bg-emerald-700/35 text-emerald-100'
                          : 'border-white/15 bg-white/5 text-white hover:border-[#D4A43A]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#D4A43A] text-base font-black text-[#0D0C0B]">
                            {it.qty}
                          </span>
                          <span className="text-lg font-black">{it.name}</span>
                        </div>
                        {it.kitchenReady ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-black text-black">
                            <CheckCircle2 className="h-4 w-4" />
                            جاهز
                          </span>
                        ) : (
                          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/75">
                            اضغط للجاهزية
                          </span>
                        )}
                      </div>

                      {/* Extras in BIG RED BOLD */}
                      {it.extras && it.extras.length > 0 && (
                        <p className="mt-2 rounded-xl bg-red-600/20 px-3 py-1.5 text-base font-black text-red-400">
                          + {it.extras.map((ex: any) => `${ex.name}${ex.qty > 1 ? ` ×${ex.qty}` : ''}`).join(' • ')}
                        </p>
                      )}

                      {it.note && (
                        <p className="mt-1.5 rounded-xl bg-amber-500/20 px-3 py-1 text-sm font-extrabold text-amber-300">
                          ملاحظة: {it.note}
                        </p>
                      )}
                    </button>
                  ))}

                  {/* Held items indicator (NOT sent for prep yet) */}
                  {heldItems.length > 0 && (
                    <div className="rounded-2xl border border-amber-400/50 bg-amber-900/25 p-3">
                      <p className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                        <PauseCircle className="h-4 w-4" />
                        <span>أصناف معلّقة (Hold) — لا تُحضّر إلا بعد فك الهولد من الكاشير:</span>
                      </p>
                      <ul className="mt-1.5 space-y-1 text-xs font-bold text-amber-100/80">
                        {heldItems.map((h: any) => (
                          <li key={h.lineId}>• {h.qty}× {h.name}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {order.notes && (
                  <div className="border-t border-white/10 bg-black/30 px-4 py-2.5 text-xs font-bold text-[#D4A43A]">
                    ملاحظات الطلب: {order.notes}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
